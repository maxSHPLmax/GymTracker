/**
 * U5 sync engine: pure logic over the local store and a server interface, so tests use a fake.
 *
 * One sync = pull, then push:
 * - Pull fetches every page after the saved cursor, then applies the rows in one transaction,
 *   parents before children, last writer wins per row (an incoming row replaces the local one only
 *   if its updated_at is newer). Pulled rows keep their own timestamps. Then plan_day conflicts are
 *   resolved (one live day per weekday) and the cursor is saved.
 * - Push sends every local row with updated_at after the push mark, in batches of 200, parents
 *   first. The mark moves only when every batch was sent, so a broken push is simply sent again.
 * Any failure leaves the store as it was before that step; the next sync tries again.
 */
import type { SqlValue } from '@/store/driver';
import type { Store, SyncedRow, TableName } from '@/store/store';

/** Parents before children, so a child never arrives before the row it points to. */
export const SYNC_ORDER: TableName[] = [
  'exercise',
  'workout',
  'plan_day',
  'settings',
  'workout_exercise',
  'plan_exercise',
  'set',
  'plan_set',
];

/**
 * D30: only these settings travel; everything else (first start, running rest, sync state) stays on
 * the device. U8 (D35) adds the warm-up rest, U10 (D39) the weekly goal.
 */
export const SYNCED_SETTINGS = ['rest_sound', 'rest_vibrate', 'rest_warmup_s', 'weekly_goal', 'language'];

/** Device-only settings keys of the sync itself. */
export const SYNC_KEYS = {
  cursor: 'sync_cursor',
  pushMark: 'sync_push_mark',
  lastSyncAt: 'sync_last_at',
} as const;

const PARENTS: Partial<Record<TableName, [string, TableName][]>> = {
  workout_exercise: [
    ['workout_id', 'workout'],
    ['exercise_id', 'exercise'],
  ],
  set: [['workout_exercise_id', 'workout_exercise']],
  plan_exercise: [
    ['plan_day_id', 'plan_day'],
    ['exercise_id', 'exercise'],
  ],
  plan_set: [['plan_exercise_id', 'plan_exercise']],
};

export const PUSH_BATCH = 200;
export const PULL_LIMIT = 500;

export type Row = Record<string, SqlValue | undefined> & { id: string; updated_at: string };

export interface Change {
  table: TableName;
  row: Row;
}

export interface PushResult {
  accepted: number;
  rejected: { table: string; id: string | null; reason: string }[];
}

export interface PullResult {
  changes: Change[];
  cursor: number;
  more: boolean;
}

/** The server as the engine sees it (http.ts in the app, a fake in tests). */
export interface SyncApi {
  push(changes: Change[]): Promise<PushResult>;
  pull(cursor: number, limit: number): Promise<PullResult>;
}

/** The token was refused: sign in again. Nothing local changes. */
export class AuthExpiredError extends Error {
  constructor() {
    super('The session has expired. Sign in again.');
    this.name = 'AuthExpiredError';
  }
}

/** The server cannot be reached (Tailscale off, server down, no network). */
export class OfflineError extends Error {
  constructor(message = 'Cannot reach the server.') {
    super(message);
    this.name = 'OfflineError';
  }
}

function syncedSettingsFilter(table: TableName): string {
  return table === 'settings' ? ` AND key IN (${SYNCED_SETTINGS.map((k) => `'${k}'`).join(', ')})` : '';
}

async function getMark(store: Store): Promise<string> {
  return (await store.getSetting(SYNC_KEYS.pushMark)) ?? '';
}

/** Local rows changed since the last successful push, parents first. */
export async function localChanges(store: Store): Promise<Change[]> {
  const mark = await getMark(store);
  const out: Change[] = [];
  for (const table of SYNC_ORDER) {
    const rows = await store.select<Row>(
      `SELECT * FROM "${table}" WHERE updated_at > ?${syncedSettingsFilter(table)} ORDER BY updated_at, id`,
      [mark],
    );
    for (const row of rows) out.push({ table, row });
  }
  return out;
}

/** "N changes waiting" on the account screen. */
export async function pendingCount(store: Store): Promise<number> {
  const mark = await getMark(store);
  let n = 0;
  for (const table of SYNC_ORDER) {
    const r = await store.selectOne<{ n: number }>(
      `SELECT COUNT(*) AS n FROM "${table}" WHERE updated_at > ?${syncedSettingsFilter(table)}`,
      [mark],
    );
    n += r?.n ?? 0;
  }
  return n;
}

export interface ApplyResult {
  applied: number;
  skipped: number;
}

/** Applies pulled rows with last writer wins, parents first, in one transaction. */
export async function applyChanges(store: Store, changes: Change[]): Promise<ApplyResult> {
  const result: ApplyResult = { applied: 0, skipped: 0 };
  if (!changes.length) return result;
  const columns = new Map<TableName, Set<string>>();
  for (const t of SYNC_ORDER) columns.set(t, new Set(await store.columnsOf(t)));
  const byTable = new Map<TableName, Change[]>();
  for (const c of changes) {
    if (!SYNC_ORDER.includes(c.table)) {
      result.skipped++;
      continue;
    }
    if (!byTable.has(c.table)) byTable.set(c.table, []);
    byTable.get(c.table)!.push(c);
  }
  await store.transaction(async () => {
    for (const table of SYNC_ORDER) {
      for (const { row } of byTable.get(table) ?? []) {
        if (await applyRow(store, table, row, columns.get(table)!)) result.applied++;
        else result.skipped++;
      }
    }
  });
  return result;
}

async function applyRow(store: Store, table: TableName, incoming: Row, known: Set<string>): Promise<boolean> {
  if (typeof incoming?.id !== 'string' || typeof incoming.updated_at !== 'string') return false;
  if (table === 'settings' && !SYNCED_SETTINGS.includes(String(incoming.key))) return false;
  const row: Record<string, SqlValue> = {};
  for (const [k, v] of Object.entries(incoming)) if (known.has(k) && v !== undefined) row[k] = v as SqlValue;

  // Settings match by key: each device created its own row for the same key.
  const local =
    table === 'settings'
      ? await store.selectOne<SyncedRow>('SELECT * FROM settings WHERE key = ?', [String(row.key)])
      : await store.selectOne<SyncedRow>(`SELECT * FROM "${table}" WHERE id = ?`, [row.id as string]);
  if (local && !(incoming.updated_at > local.updated_at)) return false; // local is as new or newer
  if (local && table === 'settings') row.id = local.id;

  for (const [column, parent] of PARENTS[table] ?? []) {
    const parentId = row[column];
    if (parentId === undefined || parentId === null) continue;
    const found = await store.selectOne<{ id: string }>(`SELECT id FROM "${parent}" WHERE id = ?`, [parentId]);
    if (!found) {
      console.warn(`Sync: skipped a ${table} row whose ${parent} is missing`);
      return false;
    }
  }
  try {
    await store.putRemote(table, row);
    return true;
  } catch (e) {
    console.warn(`Sync: could not apply a ${table} row`, e);
    return false;
  }
}

/**
 * One live plan day per weekday: when two devices created the same weekday, the newer row stays;
 * the older one is soft deleted together with its exercises and sets (they are pushed as deleted).
 */
export async function resolvePlanDays(store: Store): Promise<number> {
  const days = await store.select<{ id: string; weekday: number; updated_at: string }>(
    'SELECT id, weekday, updated_at FROM plan_day WHERE deleted_at IS NULL ORDER BY weekday, updated_at DESC, id DESC',
  );
  let removed = 0;
  let current = 0;
  for (const d of days) {
    if (d.weekday !== current) {
      current = d.weekday; // the first of each weekday is the newest: keep it
      continue;
    }
    await store.transaction(async () => {
      const exercises = await store.select<{ id: string }>('SELECT id FROM plan_exercise WHERE plan_day_id = ? AND deleted_at IS NULL', [d.id]);
      for (const e of exercises) {
        const sets = await store.select<{ id: string }>('SELECT id FROM plan_set WHERE plan_exercise_id = ? AND deleted_at IS NULL', [e.id]);
        for (const s of sets) await store.softDelete('plan_set', s.id);
        await store.softDelete('plan_exercise', e.id);
      }
      await store.softDelete('plan_day', d.id);
    });
    removed++;
  }
  return removed;
}

export async function pullAll(store: Store, api: SyncApi): Promise<ApplyResult> {
  let cursor = Number((await store.getSetting(SYNC_KEYS.cursor)) ?? 0) || 0;
  const changes: Change[] = [];
  for (;;) {
    const page = await api.pull(cursor, PULL_LIMIT);
    changes.push(...page.changes);
    cursor = page.cursor;
    if (!page.more) break;
  }
  const result = await applyChanges(store, changes);
  await store.setSetting(SYNC_KEYS.cursor, String(cursor));
  return result;
}

export async function pushAll(store: Store, api: SyncApi): Promise<{ sent: number; rejected: number }> {
  // Rows written from now on must stay after the mark, even if another device's clock runs ahead.
  const before = new Date(store.now().getTime() - 1).toISOString();
  const changes = await localChanges(store);
  let rejected = 0;
  for (let i = 0; i < changes.length; i += PUSH_BATCH) {
    const res = await api.push(changes.slice(i, i + PUSH_BATCH));
    rejected += res.rejected.length;
    if (res.rejected.length) console.warn('Sync: the server refused rows', res.rejected.map((r) => `${r.table}: ${r.reason}`));
  }
  if (changes.length) {
    const newest = changes.reduce((m, c) => (c.row.updated_at > m ? c.row.updated_at : m), '');
    await store.setSetting(SYNC_KEYS.pushMark, newest < before ? newest : before);
  }
  return { sent: changes.length, rejected };
}

export interface SyncReport {
  pulled: number;
  sent: number;
  rejected: number;
  planDaysMerged: number;
}

/** Pull, resolve, push. Throws AuthExpiredError, OfflineError or another error; local data stays. */
export async function syncOnce(store: Store, api: SyncApi): Promise<SyncReport> {
  const pulled = await pullAll(store, api);
  const planDaysMerged = await resolvePlanDays(store);
  const pushed = await pushAll(store, api);
  await store.setSetting(SYNC_KEYS.lastSyncAt, store.now().toISOString());
  return { pulled: pulled.applied, sent: pushed.sent, rejected: pushed.rejected, planDaysMerged };
}

/** A new sign-in: pull everything and send everything once more, so both sides end up merged. */
export async function resetSyncState(store: Store): Promise<void> {
  await store.setSetting(SYNC_KEYS.cursor, '0');
  await store.setSetting(SYNC_KEYS.pushMark, '');
}
