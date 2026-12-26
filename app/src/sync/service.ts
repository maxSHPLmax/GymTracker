/**
 * U5 sync service: account (server, user name, token), when to sync, and the status the account
 * screen shows. Syncs on app start, a few seconds after local changes, every few minutes while the
 * app is open, on return to the app, and on "Sync now". After a failure it tries again with a
 * growing pause, so waiting changes are sent without user action when the connection returns.
 * The app never waits for the network: every sync runs in the background.
 */
import { useSyncExternalStore } from 'react';

import type { Dict } from '@/i18n';
import { notifyChange, onChange } from '@/store/context';
import type { Store } from '@/store/store';

import { AuthExpiredError, OfflineError, pendingCount, resetSyncState, syncOnce, SYNC_KEYS, type SyncApi } from './engine';
import { ServerAnswerError, SignInError, httpApi, normalizeServer, signInRequest, signOutRequest } from './http';
import { readToken, writeToken } from './token-store';

const KEYS = { server: 'sync_server', user: 'sync_user', expired: 'sync_expired' } as const;
const DEBOUNCE_MS = 4000;
const PERIOD_MS = 3 * 60 * 1000;
const RETRY_MS = [30000, 60000, 120000, 300000];

export type SyncState = 'signedOut' | 'idle' | 'syncing' | 'offline' | 'expired' | 'error';

/** What the Settings screen says about the last sync; the text comes from the language (U13). */
export type SyncMessage = { kind: 'refused'; count: number } | { kind: 'expired' } | { kind: 'offline' } | { kind: 'failed'; error: unknown };

export interface SyncStatus {
  state: SyncState;
  server: string | null;
  username: string | null;
  lastSyncAt: string | null;
  pending: number;
  message: SyncMessage | null;
}

export class MissingServerError extends Error {}

/** A sign-in or sync error in the given language; an unknown error keeps its own (technical) text. */
export function errorText(t: Dict, e: unknown): string {
  if (e instanceof SignInError) return t.account.wrongSignIn;
  if (e instanceof MissingServerError) return t.account.needsServer;
  if (e instanceof AuthExpiredError) return t.account.expired;
  if (e instanceof OfflineError) return t.account.unreachable;
  if (e instanceof ServerAnswerError) return e.status === null ? t.account.noSession : t.account.answered(e.status);
  return e instanceof Error ? e.message : String(e);
}

export function messageText(t: Dict, m: SyncMessage): string {
  switch (m.kind) {
    case 'refused':
      return t.account.refused(m.count);
    case 'expired':
      return t.account.expired;
    case 'offline':
      return t.account.offline;
    case 'failed':
      return t.account.failed(errorText(t, m.error));
  }
}

export interface Transport {
  api: (server: string, token: string) => SyncApi;
  signIn: (server: string, username: string, password: string) => Promise<string>;
  signOut: (server: string, token: string) => Promise<void>;
  readToken: () => Promise<string | null>;
  writeToken: (token: string | null) => Promise<void>;
}

const httpTransport: Transport = { api: httpApi, signIn: signInRequest, signOut: signOutRequest, readToken, writeToken };
let transport: Transport = httpTransport;

/** Tests replace the network and the token storage. */
export function setTransport(t: Transport | null): void {
  transport = t ?? httpTransport;
}

let status: SyncStatus = { state: 'signedOut', server: null, username: null, lastSyncAt: null, pending: 0, message: null };
const listeners = new Set<() => void>();
let running: Promise<void> | null = null;
let again = false;
let applying = false;
let failures = 0;
let timer: ReturnType<typeof setTimeout> | null = null;

function setStatus(patch: Partial<SyncStatus>): void {
  status = { ...status, ...patch };
  for (const l of [...listeners]) l();
}

export function getSyncStatus(): SyncStatus {
  return status;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useSyncStatus(): SyncStatus {
  return useSyncExternalStore(subscribe, getSyncStatus, getSyncStatus);
}

/** Reads the account and counts from the store (no network). */
export async function refreshStatus(store: Store): Promise<SyncStatus> {
  const [server, username, expired, lastSyncAt, token, pending] = await Promise.all([
    store.getSetting(KEYS.server),
    store.getSetting(KEYS.user),
    store.getSetting(KEYS.expired),
    store.getSetting(SYNC_KEYS.lastSyncAt),
    transport.readToken(),
    pendingCount(store),
  ]);
  const state: SyncState = token ? (status.state === 'signedOut' || status.state === 'expired' ? 'idle' : status.state) : expired ? 'expired' : 'signedOut';
  setStatus({ server, username, lastSyncAt, pending, state });
  return status;
}

function schedule(store: Store, ms: number): void {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void syncNow(store);
  }, ms);
}

/** One sync now (or right after the running one). Never throws; the result is in the status. */
export function syncNow(store: Store): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    try {
      do {
        again = false;
        await runOnce(store);
      } while (again);
    } finally {
      running = null;
    }
  })();
  return running;
}

async function runOnce(store: Store): Promise<void> {
  const [server, token] = [await store.getSetting(KEYS.server), await transport.readToken()];
  if (!server || !token) {
    await refreshStatus(store);
    return;
  }
  setStatus({ state: 'syncing', message: null });
  try {
    const report = await syncOnce(store, transport.api(server, token));
    failures = 0;
    setStatus({ state: 'idle', message: report.rejected ? { kind: 'refused', count: report.rejected } : null });
    if (report.pulled || report.planDaysMerged) {
      applying = true;
      try {
        notifyChange();
      } finally {
        applying = false;
      }
    }
  } catch (e) {
    if (e instanceof AuthExpiredError) {
      await transport.writeToken(null);
      await store.setSetting(KEYS.expired, '1');
      setStatus({ state: 'expired', message: { kind: 'expired' } });
    } else {
      const offline = e instanceof OfflineError;
      setStatus({
        state: offline ? 'offline' : 'error',
        message: offline ? { kind: 'offline' } : { kind: 'failed', error: e },
      });
      schedule(store, RETRY_MS[Math.min(failures, RETRY_MS.length - 1)]);
      failures++;
    }
  }
  await refreshStatus(store);
}

/**
 * Root layout calls this once the store is open: sync now, after local changes (debounced) and
 * every few minutes. Returns the function that stops it.
 */
export function startSync(store: Store): () => void {
  void refreshStatus(store).then(() => syncNow(store));
  const off = onChange(() => {
    if (applying) return;
    void refreshStatus(store);
    if (status.state !== 'signedOut' && status.state !== 'expired') schedule(store, DEBOUNCE_MS);
  });
  const period = setInterval(() => void syncNow(store), PERIOD_MS);
  return () => {
    off();
    clearInterval(period);
    if (timer) clearTimeout(timer);
    timer = null;
  };
}

/** Signs in, then merges: everything is pulled and everything local is sent once (nothing is deleted). */
export async function signIn(store: Store, address: string, username: string, password: string): Promise<void> {
  const server = normalizeServer(address);
  if (!server) throw new MissingServerError('Enter the server address.');
  const token = await transport.signIn(server, username.trim(), password);
  await transport.writeToken(token);
  await store.setSetting(KEYS.server, server);
  await store.setSetting(KEYS.user, username.trim());
  await store.setSetting(KEYS.expired, null);
  await resetSyncState(store);
  failures = 0;
  setStatus({ state: 'idle', message: null });
  await syncNow(store);
}

/** Signs out on this device; all local data stays. */
export async function signOut(store: Store): Promise<void> {
  const [server, token] = [await store.getSetting(KEYS.server), await transport.readToken()];
  if (server && token) await transport.signOut(server, token).catch(() => {});
  await transport.writeToken(null);
  await store.setSetting(KEYS.expired, null);
  if (timer) clearTimeout(timer);
  timer = null;
  setStatus({ state: 'signedOut', message: null });
  await refreshStatus(store);
}
