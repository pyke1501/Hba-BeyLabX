import { createAccountState, createExportJson, getAllParts, parseImportJson, validateMetaSnapshotJson } from '../src/db/storage.ts';
import { BACKUP_INPUT_LIMIT } from '../src/db/inputLimits.ts';
import { CATALOGUE } from '../src/data/parts.ts';
import { inspectAssembly, validateDeck } from '../src/engine/assembly.ts';
import { computeComboBenchmarks, computePartBenchmarks } from '../src/engine/benchmark.ts';
import {
  createSession,
  deleteSession,
  findSession,
  pingDatabase,
  readSnapshot,
  writeSnapshot,
} from './database.js';

const SESSION = 'beylab_session';
const LOGIN = 'beylab_login';
const SESSION_SECONDS = 60 * 60 * 24 * 30;
const MAX_BACKUP_BYTES = BACKUP_INPUT_LIMIT;
const encoder = new TextEncoder();

const headers = {
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
};
const json = (body, status = 200) => Response.json(body, { status, headers });
function sessionCookie(env, name, value, seconds) {
  const secure = env.APP_ORIGIN.startsWith('https://');
  return `${secure ? '__Host-' : ''}${name}=${value}; Path=/; ${secure ? 'Secure; ' : ''}HttpOnly; SameSite=Lax; Max-Age=${seconds}`;
}
const cookieName = (env, name) => env.APP_ORIGIN.startsWith('https://') ? '__Host-' + name : name;
const readCookie = (request, name) => request.headers.get('Cookie')?.split(';')
  .map((part) => part.trim()).find((part) => part.startsWith(name + '='))?.slice(name.length + 1);
const base64url = (bytes) => btoa(String.fromCharCode(...bytes))
  .replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
const randomId = () => base64url(crypto.getRandomValues(new Uint8Array(32)));
const sha256 = async (text) => base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(text))));
const now = () => Math.floor(Date.now() / 1000);

function redirect(location, ...cookies) {
  const response = new Response(null, { status: 303, headers: { ...headers, Location: location } });
  for (const item of cookies) response.headers.append('Set-Cookie', item);
  return response;
}

async function beginLogin(env) {
  const state = randomId();
  const verifier = randomId();
  const authorization = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  authorization.search = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: env.APP_ORIGIN + '/api/auth/callback',
    response_type: 'code',
    scope: 'openid email',
    state,
    code_challenge: await sha256(verifier),
    code_challenge_method: 'S256',
    prompt: 'select_account',
  }).toString();
  return redirect(authorization.href, sessionCookie(env, LOGIN, `${state}.${verifier}`, 600));
}

async function finishLogin(request, url, env) {
  const expiredLogin = sessionCookie(env, LOGIN, '', 0);
  const failed = () => redirect('/?cloud=login-failed', expiredLogin);
  const [state, verifier] = (readCookie(request, cookieName(env, LOGIN)) ?? '').split('.');
  const code = url.searchParams.get('code');
  if (!state || !verifier || !code || state !== url.searchParams.get('state')) return failed();

  try {
    const token = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
      body: new URLSearchParams({
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: env.APP_ORIGIN + '/api/auth/callback',
        grant_type: 'authorization_code',
        code,
        code_verifier: verifier,
      }),
    });
    if (!token.ok) return failed();
    const { access_token: accessToken } = await token.json();
    if (typeof accessToken !== 'string' || !accessToken) return failed();
    const profile = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    });
    if (!profile.ok) return failed();
    const { sub, email, email_verified: verified } = await profile.json();
    if (typeof sub !== 'string' || !sub || typeof email !== 'string' || verified !== true) return failed();
    const session = randomId();
    const hashed = await sha256(session);
    const current = now();
    await createSession(env.DB, {
      tokenHash: hashed,
      userId: `google:${sub}`,
      email,
      expiresAt: current + SESSION_SECONDS,
      nowSeconds: current,
    });
    return redirect('/?cloud=account', expiredLogin, sessionCookie(env, SESSION, session, SESSION_SECONDS));
  } catch {
    return failed();
  }
}

async function bodyText(request) {
  if (!request.body) return '';
  if (Number(request.headers.get('Content-Length')) > MAX_BACKUP_BYTES) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0;
  let text = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return text + decoder.decode();
      bytes += value.byteLength;
      if (bytes > MAX_BACKUP_BYTES) return null;
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

class ApiError extends Error {
  constructor(code, status) {
    super(code);
    this.status = status;
  }
}

function expectedRevision(request) {
  const version = request.headers.get('If-Match');
  const expected = version && /^"\d+"$/.test(version) ? Number(version.slice(1, -1)) : NaN;
  if (!Number.isSafeInteger(expected) || expected >= Number.MAX_SAFE_INTEGER)
    throw new ApiError('revision_required', 428);
  return expected;
}

async function readPayload(request) {
  if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json')
    throw new ApiError('invalid_backup', 415);
  const text = await bodyText(request);
  if (text === null) throw new ApiError('too_large', 413);
  try {
    return JSON.parse(text);
  } catch {
    throw new ApiError('invalid_backup', 400);
  }
}

function validState(data) {
  try {
    return parseImportJson(JSON.stringify(data));
  } catch {
    throw new ApiError('invalid_backup', 400);
  }
}

async function commit(db, userId, revision, data, status = 200, email) {
  const backup = createExportJson(data);
  if (encoder.encode(backup).byteLength > MAX_BACKUP_BYTES) throw new ApiError('too_large', 413);
  const result = await writeSnapshot(db, userId, revision, data, email);
  if (!result) throw new ApiError('revision_conflict', 409);
  return json(result, status);
}

const collections = new Set(['matches', 'combos', 'decks']);
const singletons = new Map([
  ['inventory', ['inventory']],
  ['custom-parts', ['customBlades', 'customRatchets', 'customBits']],
  ['drafts', ['matchDraft', 'fieldDraft']],
  ['meta', ['metaSnapshot', 'metaFeedUrl']],
]);

function asObject(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new ApiError('invalid_backup', 400);
  return value;
}

function removeComboReferences(state, id, deleted) {
  state.decks = state.decks.filter((deck) => !deck.comboIds.includes(id));
  state.matches = state.matches.map((match) => ({ ...match, rounds: match.rounds.map((round) =>
    round.myComboId === id && !round.comboSnapshot ? { ...round, comboSnapshot: deleted } : round,
  ) }));
}

async function resource(request, db, userId, name, id, email) {
  const method = request.method;
  const row = await readSnapshot(db, userId);
  const state = row.data ? parseImportJson(JSON.stringify(row.data)) : createAccountState();
  if (name === 'benchmark') {
    if (method !== 'GET') throw new ApiError('method_not_allowed', 405);
    return json({ revision: row.revision, data: {
      combos: computeComboBenchmarks(state.combos, state.matches, state.metaSnapshot),
      parts: computePartBenchmarks(state.combos, state.matches),
    } });
  }
  const items = collections.has(name) ? state[name] : undefined;
  const keys = singletons.get(name);
  const index = id && items ? items.findIndex((item) => item.id === id) : -1;
  if (id && index < 0) throw new ApiError('not_found', 404);
  const data = () => items ? (id ? items[index] : items)
    : name === 'inventory' ? state.inventory : Object.fromEntries(keys.map((key) => [key, state[key] ?? null]));
  if (method === 'GET') return json({ revision: row.revision, data: data() });
  if (items ? !((method === 'POST' && !id) || (id && ['PUT', 'DELETE'].includes(method))) : method !== 'PUT')
    throw new ApiError('method_not_allowed', 405);
  const expected = expectedRevision(request);
  if (row.revision !== expected) throw new ApiError('revision_conflict', 409);

  if (items && method === 'DELETE') {
    const [deleted] = items.splice(index, 1);
    if (name === 'combos') removeComboReferences(state, id, deleted);
  } else {
    const input = asObject(await readPayload(request));
    if (items) {
      if (typeof input.id !== 'string' || !input.id.trim() || (id && input.id !== id))
        throw new ApiError('invalid_backup', 400);
      if (method === 'POST') {
        if (items.some((item) => item.id === input.id)) throw new ApiError('duplicate_id', 409);
        items.unshift(input);
      } else items[index] = input;
    } else if (name === 'inventory') state.inventory = input;
    else {
      if (Object.keys(input).some((key) => !keys.includes(key)) ||
          (name !== 'drafts' && keys.some((key) => !Object.hasOwn(input, key))))
        throw new ApiError('invalid_backup', 400);
      for (const key of keys) state[key] = name === 'drafts' ? input[key] ?? undefined : input[key];
      if (name === 'meta') {
        if (typeof state.metaFeedUrl !== 'string') throw new ApiError('invalid_backup', 400);
        try { state.metaSnapshot = validateMetaSnapshotJson(JSON.stringify(state.metaSnapshot)); }
        catch { throw new ApiError('invalid_backup', 400); }
      }
    }
  }

  const validated = validState(state);
  const parts = getAllParts(validated);
  if (method !== 'DELETE' && name === 'combos') {
    const combo = validated.combos[method === 'POST' ? 0 : index];
    if (!inspectAssembly(combo, parts, validated.inventory).valid) throw new ApiError('invalid_combo', 422);
    const affected = validated.decks.filter((deck) => deck.comboIds.includes(combo.id));
    if (affected.some((deck) => !validateDeck(deck.comboIds.map((member) =>
      validated.combos.find((item) => item.id === member)), parts, validated.inventory).valid))
      throw new ApiError('invalid_deck', 422);
  }
  if (method !== 'DELETE' && name === 'decks') {
    const deck = validated.decks[method === 'POST' ? 0 : index];
    if (!validateDeck(deck.comboIds.map((member) => validated.combos.find((combo) => combo.id === member)),
      parts, validated.inventory).valid) throw new ApiError('invalid_deck', 422);
  }
  return await commit(db, userId, expected, validated, method === 'POST' ? 201 : 200, email);
}

export function createApi(env) {
  return async (request) => {
    try {
      return await route(request, env);
    } catch (error) {
      if (error instanceof ApiError) return json({ error: error.message }, error.status);
      // Avoid logging credentials, backup content, or other account data.
      console.error('BeyLab API request failed:', error?.code ?? error?.name ?? 'Error');
      return json({ error: 'cloud_unavailable' }, 503);
    }
  };
}

async function route(request, env) {
  const url = new URL(request.url);
  const method = request.method;
  const path = url.pathname;
  if (path === '/api/health' && method === 'GET') {
    await pingDatabase(env.DB);
    return json({ status: 'ok' });
  }
  if (path === '/api/catalogue' && method === 'GET') return json({ data: CATALOGUE });
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || url.origin !== env.APP_ORIGIN)
    return json({ error: 'cloud_unavailable' }, 503);
  if (method !== 'GET' && request.headers.get('Origin') !== env.APP_ORIGIN)
    return json({ error: 'invalid_origin' }, 403);
  if (path === '/api/auth/login' && method === 'GET') return beginLogin(env);
  if (path === '/api/auth/callback' && method === 'GET') return finishLogin(request, url, env);

  const token = readCookie(request, cookieName(env, SESSION));
  const hash = token && /^[\w-]{43}$/.test(token) ? await sha256(token) : null;
  if (path === '/api/auth/logout' && method === 'POST') {
    if (hash) await deleteSession(env.DB, hash);
    return new Response(null, { status: 204, headers: { ...headers, 'Set-Cookie': sessionCookie(env, SESSION, '', 0) } });
  }
  const user = hash ? await findSession(env.DB, hash, now()) : null;
  if (!user) return json({ error: 'sign_in_required' }, 401);
  if (path === '/api/session' && method === 'GET') return json(user);
  const account = request.headers.get('X-BeyLab-Account');
  if (account !== user.id) return json({ error: 'account_changed' }, 409);

  if (path === '/api/profile' || path === '/api/backup') {
    if (method === 'GET') {
      const row = await readSnapshot(env.DB, user.id);
      return path === '/api/backup'
        ? json({
            revision: row.revision,
            updatedAt: row.updatedAt,
            backup: row.data ? createExportJson(row.data) : null,
          })
        : json({
            revision: row.revision,
            updatedAt: row.updatedAt,
            data: row.data,
          });
    }
    if (method !== 'PUT') throw new ApiError('method_not_allowed', 405);
    const expected = expectedRevision(request);
    const payload = asObject(await readPayload(request));
    if (path === '/api/backup' && (payload.app !== 'BeyLabX' || payload.schemaVersion !== 1 || !payload.data))
      throw new ApiError('invalid_backup', 400);
    return await commit(env.DB, user.id, expected, validState(payload), 200, user.email);
  }
  const [, , name, encodedId, ...extra] = path.split('/');
  if (extra.length || !(collections.has(name) || (!encodedId && (singletons.has(name) || name === 'benchmark'))))
    throw new ApiError('not_found', 404);
  let id;
  try { id = encodedId ? decodeURIComponent(encodedId) : undefined; }
  catch { throw new ApiError('not_found', 404); }
  return resource(request, env.DB, user.id, name, id, user.email);
}

