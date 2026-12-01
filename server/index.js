import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { BACKUP_INPUT_LIMIT } from '../src/db/inputLimits.ts';
import { createApi } from './api.js';
import { openDatabase } from './database.js';

main().catch((error) => {
  console.error('BeyLab X server failed to start:', error?.message ?? error);
  process.exit(1);
});

async function main() {
  const db = await openDatabase();
  if (process.argv.includes('--migrate-only')) {
    await db.close();
    console.log('BeyLab X database is ready.');
    return;
  }
  start(db);
}

function start(db) {
  const host = process.env.HOST || '127.0.0.1';
  const port = Number(process.env.PORT || 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT');
  const origin = new URL(process.env.APP_ORIGIN || `http://localhost:${port}`);
  if (origin.href !== origin.origin + '/' ||
      !(origin.protocol === 'https:' ||
        (origin.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname)))) {
    throw new Error('APP_ORIGIN must be an HTTPS origin or a loopback HTTP origin');
  }
  const api = createApi({
    DB: db,
    APP_ORIGIN: origin.origin,
    GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
  });
  const directory = fileURLToPath(new URL('../dist', import.meta.url));
  const server = createServer({ requestTimeout: 30_000, headersTimeout: 10_000 }, async (incoming, outgoing) => {
    setSecurityHeaders(outgoing, origin);
    try {
      if (!incoming.url?.startsWith('/') || incoming.url.startsWith('//'))
        return outgoing.writeHead(400).end();
      const url = new URL(incoming.url, origin);
      if (url.origin !== origin.origin) return outgoing.writeHead(400).end();
      if (!url.pathname.startsWith('/api/')) return await serveAsset(incoming, outgoing, url, directory);
      const body = await requestBody(incoming);
      if (body === null) {
        incoming.resume();
        outgoing.writeHead(413, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', Connection: 'close' });
        return outgoing.end(JSON.stringify({ error: 'too_large' }));
      }
      const response = await api(new Request(url, { method: incoming.method, headers: incoming.headers, body }));
      for (const [name, value] of response.headers) {
        if (name !== 'set-cookie') outgoing.setHeader(name, value);
      }
      if (response.headers.has('Set-Cookie')) outgoing.setHeader('Set-Cookie', response.headers.getSetCookie());
      outgoing.writeHead(response.status);
      if (!response.body || incoming.method === 'HEAD') return outgoing.end();
      await pipeline(response.body, outgoing);
    } catch (error) {
      if (outgoing.destroyed) return;
      console.error('BeyLab HTTP request failed:', error?.code ?? error?.name ?? 'Error');
      if (!outgoing.headersSent) outgoing.writeHead(500, { 'Cache-Control': 'no-store' });
      outgoing.end();
    }
  });
  server.listen(port, host, () => console.log(`BeyLab X listening on ${host}:${port} (${origin.origin})`));
  const shutdown = () => server.close(() => {
    void db.close().catch(() => {});
  });
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

async function requestBody(incoming) {
  if (incoming.method === 'GET' || incoming.method === 'HEAD') return undefined;
  if (Number(incoming.headers['content-length']) > BACKUP_INPUT_LIMIT) return null;
  const chunks = [];
  let size = 0;
  for await (const chunk of incoming.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > BACKUP_INPUT_LIMIT) return null;
    chunks.push(chunk);
  }
  return chunks.length ? Buffer.concat(chunks, size) : undefined;
}

function setSecurityHeaders(response, origin) {
  response.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self' https://raw.githubusercontent.com; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'none'");
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('X-Frame-Options', 'DENY');
  response.setHeader('Referrer-Policy', 'no-referrer');
  response.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (origin.protocol === 'https:') response.setHeader('Strict-Transport-Security', 'max-age=31536000');
}

const contentType = new Map([
  ['.html', 'text/html; charset=utf-8'], ['.js', 'text/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'], ['.json', 'application/json'], ['.webp', 'image/webp'],
  ['.png', 'image/png'], ['.woff2', 'font/woff2'], ['.md', 'text/plain; charset=utf-8'],
  ['.txt', 'text/plain; charset=utf-8'],
]);

async function serveAsset(request, response, url, directory) {
  if (request.method !== 'GET' && request.method !== 'HEAD')
    return response.writeHead(405, { Allow: 'GET, HEAD' }).end();
  let path;
  try { path = decodeURIComponent(url.pathname); }
  catch { return response.writeHead(400).end(); }
  const filename = resolve(directory, '.' + (path === '/' ? '/index.html' : path));
  const mime = contentType.get(extname(filename));
  if (!filename.startsWith(directory + sep) || !mime) return response.writeHead(404).end();
  const file = await stat(filename).catch(() => null);
  if (!file?.isFile()) return response.writeHead(404).end();
  response.writeHead(200, {
    'Content-Type': mime,
    'Content-Length': file.size,
    'Cache-Control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
  });
  if (request.method === 'HEAD') response.end();
  else await pipeline(createReadStream(filename), response);
}
