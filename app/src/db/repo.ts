import type { SqlDb, SqlValue } from './types';

export const SYNCED_TABLES = ['exercise', 'workout', 'workout_exercise', 'workout_set'] as const;
export type SyncedTable = (typeof SYNCED_TABLES)[number];

export type Row = Record<string, SqlValue>;

const COLUMN = /^[a-z_]+$/;

function assertTable(t: string): asserts t is SyncedTable {
  if (!(SYNCED_TABLES as readonly string[]).includes(t)) throw new Error(`Unknown table ${t}`);
}

/** Insert or replace a row. Sets updated_at (and created_at on first write). The caller supplies the UUID id. */
export async function upsert(db: SqlDb, table: SyncedTable, row: Row, now: string = new Date().toISOString()): Promise<void> {
  assertTable(table);
  if (!row.id) throw new Error('row.id (a UUID) is required');
  const existing = await db.all<{ created_at: string }>(`SELECT created_at FROM ${table} WHERE id = ?`, [row.id]);
  const full: Row = { ...row, created_at: existing[0]?.created_at ?? now, updated_at: now, deleted_at: row.deleted_at ?? null };
  const cols = Object.keys(full);
  for (const c of cols) if (!COLUMN.test(c)) throw new Error(`Bad column ${c}`);
  const sql = `INSERT OR REPLACE INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`;
  await db.run(sql, cols.map((c) => full[c]));
}

/** Soft delete: the row stays (for sync) with deleted_at set. */
export async function softDelete(db: SqlDb, table: SyncedTable, id: string, now: string = new Date().toISOString()): Promise<void> {
  assertTable(table);
  await db.run(`UPDATE ${table} SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL`, [now, now, id]);
}

/** List live rows (not soft-deleted). */
export async function list(db: SqlDb, table: SyncedTable, orderBy = 'created_at'): Promise<Row[]> {
  assertTable(table);
  if (!COLUMN.test(orderBy)) throw new Error(`Bad column ${orderBy}`);
  return db.all<Row>(`SELECT * FROM ${table} WHERE deleted_at IS NULL ORDER BY ${orderBy}`);
}

export async function get(db: SqlDb, table: SyncedTable, id: string): Promise<Row | undefined> {
  assertTable(table);
  const rows = await db.all<Row>(`SELECT * FROM ${table} WHERE id = ?`, [id]);
  return rows[0];
}

/** Rows changed since a timestamp, including soft-deleted ones. Used by sync (U5). */
export async function changedSince(db: SqlDb, table: SyncedTable, since: string): Promise<Row[]> {
  assertTable(table);
  return db.all<Row>(`SELECT * FROM ${table} WHERE updated_at > ? ORDER BY updated_at`, [since]);
}
