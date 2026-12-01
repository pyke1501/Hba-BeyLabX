import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createAccountState, createDefaultState, createExportJson, parseImportJson } from '../src/db/storage';
import { createApi } from '../server/api.js';
import { openDatabase } from '../server/database.js';

const origin = 'https://beylab.example';
const tokenA = 'a'.repeat(43);
const tokenB = 'b'.repeat(43);
let sqlite;
let api;

function handle(path, { token, method = 'GET', account, body, revision, length, from = origin } = {}) {
  const headers = new Headers();
  if (token) headers.set('Cookie', `__Host-beylab_session=${token}`);
  if (account) headers.set('X-BeyLab-Account', account);
  if (method !== 'GET') headers.set('Origin', from);
  if (body) headers.set('Content-Type', 'application/json');
  if (length) headers.set('Content-Length', String(length));
  if (revision !== undefined) headers.set('If-Match', `"${revision}"`);
  return api(new Request(origin + path, { method, headers, body }));
}

async function addSession(token, id) {
  const hash = Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)))
    .toString('base64url');
  sqlite.prepare('INSERT INTO sessions VALUES (?, ?, ?, ?)').run(hash, id, 'player@example.com', 9999999999);
}

beforeEach(async () => {
  sqlite = openDatabase(':memory:');
  api = createApi({
    APP_ORIGIN: origin, GOOGLE_CLIENT_ID: 'test-client', GOOGLE_CLIENT_SECRET: 'test-only', DB: sqlite,
  });
  await addSession(tokenA, 'google:100');
  await addSession(tokenB, 'google:200');
});

afterEach(() => {
  vi.unstubAllGlobals();
  sqlite.close();
});

it('isolates two accounts and rejects a changed session even with a valid cookie', async () => {
  const a = { token: tokenA, account: 'google:100' };
  const b = { token: tokenB, account: 'google:200' };
  const backup = createExportJson({ ...createAccountState(), metaFeedUrl: 'my personal source' });
  const saved = await handle('/api/backup', { ...a, method: 'PUT', body: backup, revision: 0 });
  expect(saved.status).toBe(200);
  expect(saved.headers.get('Cache-Control')).toBe('private, no-store');
  expect(await (await handle('/api/backup', b)).json()).toMatchObject({ revision: 0, backup: null });
  expect((await handle('/api/backup', { ...a, token: tokenB })).status).toBe(409);
  expect((await handle('/api/backup', { ...a, token: undefined })).status).toBe(401);
  const remote = await (await handle('/api/backup', a)).json();
  expect(parseImportJson(remote.backup).metaFeedUrl).toBe('my personal source');
});

it('allows a single writer for each revision and preserves the newer copy', async () => {
  const a = { token: tokenA, account: 'google:100', method: 'PUT' };
  const backup = (name) => createExportJson({ ...createAccountState(), metaFeedUrl: name });
  expect((await handle('/api/backup', { ...a, body: backup('first'), revision: 0 })).status).toBe(200);
  const responses = await Promise.all([
    handle('/api/backup', { ...a, body: backup('second'), revision: 1 }),
    handle('/api/backup', { ...a, body: backup('third'), revision: 1 }),
  ]);
  expect(responses.map((res) => res.status).sort()).toEqual([200, 409]);
  expect(sqlite.prepare('SELECT revision FROM personal_data').get().revision).toBe(2);
  expect((await handle('/api/backup', { ...a, body: backup('another initial'), revision: 0 })).status).toBe(409);
});

it('requires the same origin and a valid, size-limited backup', async () => {
  const a = { token: tokenA, account: 'google:100', method: 'PUT', revision: 0 };
  expect((await handle('/api/backup', { ...a, from: 'https://elsewhere.example', body: '{}' })).status).toBe(403);
  expect((await handle('/api/backup', { ...a, body: '{}' })).status).toBe(400);
  expect((await handle('/api/backup', { ...a, body: '{}', length: 25 * 1024 * 1024 + 1 })).status).toBe(413);
  expect(sqlite.prepare('SELECT count(*) AS count FROM personal_data').get().count).toBe(0);
});

it('checks the OAuth state, starts an independent session, and revokes it on logout', async () => {
  const login = await handle('/api/auth/login');
  const url = new URL(login.headers.get('Location'));
  expect(url.origin).toBe('https://accounts.google.com');
  expect(url.searchParams.get('code_challenge_method')).toBe('S256');
  const loginCookie = login.headers.get('Set-Cookie').split(';')[0];
  const callback = (state) => api(new Request(
    `${origin}/api/auth/callback?code=test-code&state=${state}`,
    { headers: { Cookie: loginCookie } },
  ));
  const google = vi.fn()
    .mockResolvedValueOnce(Response.json({ access_token: 'test-token' }))
    .mockResolvedValueOnce(Response.json({ sub: '300', email: 'other@example.com', email_verified: true }));
  vi.stubGlobal('fetch', google);
  expect((await callback('different-state')).headers.get('Location')).toBe('/?cloud=login-failed');
  expect(google).not.toHaveBeenCalled();
  const ok = await callback(url.searchParams.get('state'));
  expect(ok.headers.get('Location')).toBe('/?cloud=account');
  const sessionCookie = ok.headers.getSetCookie().find((item) => item.startsWith('__Host-beylab_session='));
  expect(sessionCookie).toContain('Secure; HttpOnly; SameSite=Lax');
  const token = sessionCookie.split(';')[0].split('=')[1];
  expect(await (await handle('/api/session', { token })).json()).toEqual({
    id: 'google:300', email: 'other@example.com',
  });
  expect((await handle('/api/auth/logout', { token, method: 'POST' })).status).toBe(204);
  expect((await handle('/api/session', { token })).status).toBe(401);
});

it('keeps cloud metadata outside portable backups', () => {
  const saved = createAccountState();
  expect(saved.matches).toHaveLength(0);
  const backup = createExportJson({ ...saved, cloudDirty: true, cloudRevision: 9 });
  expect(backup).not.toContain('cloudRevision');
  expect(parseImportJson(backup).cloudRevision).toBeUndefined();
});

it('updates inventory, drafts and matches through the same revision as offline profile sync', async () => {
  const account = { token: tokenA, account: 'google:100' };
  const sample = createDefaultState();
  const mutate = (path, method, revision, data) => handle(path, {
    ...account, method, revision, body: data === undefined ? undefined : JSON.stringify(data),
  });
  expect((await mutate('/api/inventory', 'PUT', 0, sample.inventory)).status).toBe(200);
  const match = sample.matches[0];
  expect((await mutate('/api/matches', 'POST', 1, match)).status).toBe(201);
  const matchPath = '/api/matches/' + encodeURIComponent(match.id);
  expect(await (await handle(matchPath, account)).json()).toMatchObject({ revision: 2, data: { id: match.id } });
  expect((await mutate(matchPath, 'PUT', 2, { ...match, myScore: 500 })).status).toBe(400);
  expect((await mutate(matchPath, 'PUT', 2, { ...match, notes: 'edited' })).status).toBe(200);
  expect((await mutate('/api/drafts', 'PUT', 3, { matchDraft: null, fieldDraft: null })).status).toBe(200);
  expect((await mutate('/api/profile', 'PUT', 2, sample)).status).toBe(409);
  const profile = await (await handle('/api/profile', account)).json();
  expect(profile).toMatchObject({ revision: 4, data: { matches: [{ id: match.id, notes: 'edited' }] } });
  const report = await (await handle('/api/benchmark', account)).json();
  expect(report.data.combos.length).toBeGreaterThan(0);
  expect((await mutate(matchPath, 'DELETE', 4)).status).toBe(200);
  expect((await handle(matchPath, account)).status).toBe(404);
});

it('creates combos and decks, rejects dangling deck references and preserves match history on combo deletion', async () => {
  const account = { token: tokenA, account: 'google:100' };
  const sample = createDefaultState();
  let revision = 0;
  const post = (path, data) => handle(path, { ...account, method: 'POST', revision, body: JSON.stringify(data) });
  const deck = sample.decks[0];
  expect((await post('/api/decks', deck)).status).toBe(422);
  for (const id of deck.comboIds) {
    expect((await post('/api/combos', sample.combos.find((combo) => combo.id === id))).status).toBe(201);
    revision++;
  }
  expect((await post('/api/decks', deck)).status).toBe(201);
  revision++;
  const match = sample.matches.find((entry) => entry.rounds.some((round) => round.myComboId === deck.comboIds[0]));
  expect((await post('/api/matches', match)).status).toBe(201);
  revision++;
  expect((await handle('/api/combos/' + encodeURIComponent(deck.comboIds[0]), {
    ...account, method: 'DELETE', revision,
  })).status).toBe(200);
  const { data } = await (await handle('/api/profile', account)).json();
  expect(data.decks).toEqual([]);
  expect(data.matches[0].rounds.find((round) => round.myComboId === deck.comboIds[0]).comboSnapshot)
    .toMatchObject({ id: deck.comboIds[0] });
});

it('serves health and catalogue without sign-in and protects custom parts and Meta updates', async () => {
  const account = { token: tokenA, account: 'google:100' };
  expect((await handle('/api/health')).status).toBe(200);
  expect((await (await handle('/api/catalogue')).json()).data).toHaveLength(289);
  expect((await handle('/api/meta')).status).toBe(401);
  const sample = createDefaultState();
  expect((await handle('/api/meta', {
    ...account, method: 'PUT', revision: 0,
    body: JSON.stringify({ metaSnapshot: sample.metaSnapshot, metaFeedUrl: '' }),
  })).status).toBe(200);
  expect((await handle('/api/custom-parts', {
    ...account, method: 'PUT', revision: 1,
    body: JSON.stringify({ customBlades: [], customRatchets: [], customBits: [] }),
  })).status).toBe(200);
});
