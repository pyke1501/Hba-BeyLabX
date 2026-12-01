import { createExportJson, parseImportJson, type AppPersistedState } from './storage';
import { BACKUP_INPUT_LIMIT } from './inputLimits';

export interface CloudAccount {
  id: string;
  email: string;
}

export type CloudSession =
  | { status: 'checking' | 'guest' | 'unavailable'; account?: undefined }
  | { status: 'online' | 'offline'; account: CloudAccount };

const SESSION_KEY = 'beylab_cloud_account_v1';
export const CLOUD_LOGIN = '/api/auth/login';
export const CLOUD_LIMIT = BACKUP_INPUT_LIMIT;

function accountOf(value: unknown): CloudAccount | undefined {
  if (!value || typeof value !== 'object') return;
  const { id, email } = value as Partial<CloudAccount>;
  if (typeof id === 'string' && /^google:[\w-]+$/.test(id) && typeof email === 'string') return { id, email };
}

function rememberedAccount() {
  try {
    return accountOf(JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? 'null'));
  } catch {
    return undefined;
  }
}

export async function readCloudSession(): Promise<CloudSession> {
  try {
    const response = await fetch('/api/session', {
      cache: 'no-store', signal: AbortSignal.timeout(2500),
    });
    if (response.ok) {
      const account = accountOf(await response.json());
      if (account) {
        try { sessionStorage.setItem(SESSION_KEY, JSON.stringify(account)); } catch { /* continue */ }
        return { status: 'online', account };
      }
    }
    if (response.status === 401) {
      try { sessionStorage.removeItem(SESSION_KEY); } catch { /* continue */ }
      return { status: 'guest' };
    }
  } catch {
    // An account already opened in this tab remains available without a connection.
  }
  const account = rememberedAccount();
  return account ? { status: 'offline', account } : { status: 'unavailable' };
}

export class CloudError extends Error {
  constructor(public readonly code: string) {
    super(code);
  }
}

async function send(path: string, request: RequestInit) {
  const response = await fetch(path, { ...request, cache: 'no-store', signal: AbortSignal.timeout(15_000) });
  if (!response.ok) {
    const data = await response.json().catch(() => ({})) as { error?: string };
    throw new CloudError(data.error ?? 'cloud_unavailable');
  }
  return response;
}

export async function signOut() {
  await send('/api/auth/logout', { method: 'POST' });
  try { sessionStorage.removeItem(SESSION_KEY); } catch { /* continue */ }
}

export async function pullCloudBackup(account: CloudAccount) {
  const response = await send('/api/profile', { headers: { 'X-BeyLab-Account': account.id } });
  const { revision, data } = await response.json() as { revision: number; data: unknown };
  if (revision === 0 && data === null) return undefined;
  if (!Number.isSafeInteger(revision) || revision < 1 || !data || typeof data !== 'object')
    throw new CloudError('invalid_backup');
  return { state: parseImportJson(JSON.stringify(data)), revision };
}

export async function pushCloudBackup(account: CloudAccount, state: AppPersistedState) {
  const body = createExportJson(state);
  if (new TextEncoder().encode(body).byteLength > CLOUD_LIMIT) throw new CloudError('too_large');
  const expected = state.cloudRevision ?? 0;
  const response = await send('/api/profile', {
    method: 'PUT',
    headers: {
      'X-BeyLab-Account': account.id,
      'Content-Type': 'application/json',
      'If-Match': `"${expected}"`,
    },
    body,
  });
  const { revision } = await response.json() as { revision: number };
  if (revision !== expected + 1) throw new CloudError('invalid_backup');
  return revision;
}
