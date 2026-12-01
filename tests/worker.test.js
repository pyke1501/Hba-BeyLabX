import { expect, it, vi } from 'vitest';
import worker from '../worker.js';

it.each([
  ['GET', '/?test=https'],
  ['HEAD', '/part-images/blade-wizard-rod.webp?v=1'],
  ['POST', '/?name=combo%20test'],
])('redirects HTTP %s %s before serving an asset', (method, path) => {
  const fetch = vi.fn();
  const response = worker.fetch(new Request('http://hba-beylabx.example' + path, { method }), {
    ASSETS: { fetch },
  });
  expect(response.status).toBe(308);
  expect(response.headers.get('Location')).toBe('https://hba-beylabx.example' + path);
  expect(fetch).not.toHaveBeenCalled();
});

it('serves the original HTTPS request with the asset response headers', async () => {
  const request = new Request('https://hba-beylabx.example/?test=https');
  const asset = new Response('app', { headers: { 'Content-Security-Policy': "script-src 'self'" } });
  const fetch = vi.fn().mockResolvedValue(asset);

  await expect(worker.fetch(request, { ASSETS: { fetch } })).resolves.toBe(asset);
  expect(fetch).toHaveBeenCalledExactlyOnceWith(request);
});
