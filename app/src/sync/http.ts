/** The sync server over HTTP (server/gymtracker/server.py). Errors become AuthExpiredError or OfflineError. */
import { AuthExpiredError, OfflineError, type Change, type PullResult, type PushResult, type SyncApi } from './engine';

const TIMEOUT_MS = 15000;

/** "pi.example.ts.net:8446" → "https://pi.example.ts.net:8446"; trailing slashes removed. */
export function normalizeServer(address: string): string {
  let a = address.trim().replace(/\/+$/, '');
  if (a && !/^https?:\/\//i.test(a)) a = `https://${a}`;
  return a;
}

/**
 * U7: the web app is served by the sync server itself, so on web the address the page came from
 * is the server. Only http(s) pages count; elsewhere (Android) there is no default.
 */
export function serverFromPage(origin: string | null | undefined): string {
  return origin && /^https?:\/\/[^/]+$/i.test(origin) ? origin : '';
}

/** Thrown for a wrong user name or password; the message never says which. */
export class SignInError extends Error {
  constructor() {
    super('Wrong user name or password.');
    this.name = 'SignInError';
  }
}

/** The server answered, but not with what was asked for: an HTTP status, or no session. */
export class ServerAnswerError extends Error {
  constructor(readonly status: number | null) {
    super(status === null ? 'The server sent no session.' : `The server answered ${status}.`);
    this.name = 'ServerAnswerError';
  }
}

async function call<T>(server: string, path: string, body: unknown, token?: string): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(`${server}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch {
    throw new OfflineError();
  } finally {
    clearTimeout(timer);
  }
  if (res.status === 401) throw path === '/api/signin' ? new SignInError() : new AuthExpiredError();
  if (!res.ok) throw new ServerAnswerError(res.status);
  return (await res.json()) as T;
}

export async function signInRequest(server: string, username: string, password: string): Promise<string> {
  const r = await call<{ token: string }>(server, '/api/signin', { username, password });
  if (!r.token) throw new ServerAnswerError(null);
  return r.token;
}

export async function signOutRequest(server: string, token: string): Promise<void> {
  await call(server, '/api/signout', {}, token);
}

export function httpApi(server: string, token: string): SyncApi {
  return {
    push: (changes: Change[]) => call<PushResult>(server, '/api/sync/push', { changes }, token),
    pull: (cursor: number, limit: number) => call<PullResult>(server, '/api/sync/pull', { cursor, limit }, token),
  };
}
