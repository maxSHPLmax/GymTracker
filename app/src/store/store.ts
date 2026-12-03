/**
 * Local store: row access for the synced tables, independent of the platform.
 * Writes set updated_at; delete is soft (deleted_at). Reads skip deleted rows unless asked.
 */
import type { SqlDriver, SqlValue } from './driver';
import { migrate } from './migrations';

export const TABLES = [
  'exercise',
  'workout',
  'workout_exercise',
  'set',
  'settings',
  'plan_day',
  'plan_exercise',
  'plan_set',
] as const;
export type TableName = (typeof TABLES)[number];

export interface SyncedRow {
  id: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export type RowInput = Record<string, SqlValue>;

export interface StoreDeps {
  newId: () => string;
  now: () => Date;
}

const COLUMN = /^[a-z_]+$/;

function quote(table: TableName): string {
  if (!TABLES.includes(table)) throw new Error(`Unknown table: ${table}`);
  return `"${table}"`;
}

function columns(values: RowInput): string[] {
  const cols = Object.keys(values);
  for (const c of cols) {
    if (!COLUMN.test(c) || ['id', 'created_at', 'updated_at', 'deleted_at'].includes(c)) {
      throw new Error(`Column not allowed: ${c}`);
    }
  }
  return cols;
}

export class Store {
  constructor(
    private readonly db: SqlDriver,
    private readonly deps: StoreDeps,
  ) {}

  /** Runs pending migrations and returns the schema version. */
  open(): Promise<number> {
    return migrate(this.db);
  }

  /** The store's clock; tests pass a fixed one. */
  now(): Date {
    return this.deps.now();
  }

  private stamp(): string {
    return this.deps.now().toISOString();
  }

  /** Read-only query for feature modules; writes go through insert, update and softDelete. */
  select<T>(sql: string, params: SqlValue[] = []): Promise<T[]> {
    return this.db.all<T>(sql, params);
  }

  selectOne<T>(sql: string, params: SqlValue[] = []): Promise<T | null> {
    return this.db.first<T>(sql, params);
  }

  /** Runs several writes as one unit. */
  transaction(fn: () => Promise<void>): Promise<void> {
    return this.db.transaction(fn);
  }

  async insert<T extends SyncedRow>(table: TableName, values: RowInput): Promise<T> {
    const cols = columns(values);
    const id = this.deps.newId();
    const t = this.stamp();
    const names = ['id', ...cols, 'created_at', 'updated_at'];
    const params: SqlValue[] = [id, ...cols.map((c) => values[c]), t, t];
    await this.db.run(
      `INSERT INTO ${quote(table)} (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})`,
      params,
    );
    return (await this.get<T>(table, id, true)) as T;
  }

  async update(table: TableName, id: string, values: RowInput): Promise<boolean> {
    const cols = columns(values);
    const sets = [...cols.map((c) => `${c} = ?`), 'updated_at = ?'];
    const res = await this.db.run(
      `UPDATE ${quote(table)} SET ${sets.join(', ')} WHERE id = ? AND deleted_at IS NULL`,
      [...cols.map((c) => values[c]), this.stamp(), id],
    );
    return res.changes > 0;
  }

  async softDelete(table: TableName, id: string): Promise<boolean> {
    const t = this.stamp();
    const res = await this.db.run(
      `UPDATE ${quote(table)} SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL`,
      [t, t, id],
    );
    return res.changes > 0;
  }

  async get<T extends SyncedRow>(table: TableName, id: string, includeDeleted = false): Promise<T | null> {
    const live = includeDeleted ? '' : ' AND deleted_at IS NULL';
    return this.db.first<T>(`SELECT * FROM ${quote(table)} WHERE id = ?${live}`, [id]);
  }

  async list<T extends SyncedRow>(table: TableName, includeDeleted = false): Promise<T[]> {
    const live = includeDeleted ? '' : ' WHERE deleted_at IS NULL';
    return this.db.all<T>(`SELECT * FROM ${quote(table)}${live} ORDER BY created_at, id`);
  }

  /** Column names of a synced table, from the schema (U5: rows from another device keep known columns only). */
  async columnsOf(table: TableName): Promise<string[]> {
    const info = await this.db.all<{ name: string }>(`PRAGMA table_info(${quote(table)})`);
    return info.map((c) => c.name);
  }

  /**
   * U5 sync only: writes a row from another device as it is, with its own timestamps, inserting
   * it or replacing the row with the same id. Callers decide first that the row is newer.
   */
  async putRemote(table: TableName, row: RowInput): Promise<void> {
    const cols = Object.keys(row);
    for (const c of cols) if (!COLUMN.test(c)) throw new Error(`Column not allowed: ${c}`);
    if (!cols.includes('id')) throw new Error('A row needs an id.');
    const updates = cols.filter((c) => c !== 'id').map((c) => `${c} = excluded.${c}`);
    await this.db.run(
      `INSERT INTO ${quote(table)} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})` +
        (updates.length ? ` ON CONFLICT(id) DO UPDATE SET ${updates.join(', ')}` : ' ON CONFLICT(id) DO NOTHING'),
      cols.map((c) => row[c]),
    );
  }

  async getSetting(key: string): Promise<string | null> {
    const row = await this.db.first<{ value: string | null }>(
      'SELECT value FROM settings WHERE key = ? AND deleted_at IS NULL',
      [key],
    );
    return row ? row.value : null;
  }

  async setSetting(key: string, value: string | null): Promise<void> {
    const row = await this.db.first<{ id: string }>('SELECT id FROM settings WHERE key = ?', [key]);
    if (!row) {
      await this.insert('settings', { key, value });
      return;
    }
    await this.db.run('UPDATE settings SET value = ?, deleted_at = NULL, updated_at = ? WHERE id = ?', [
      value,
      this.stamp(),
      row.id,
    ]);
  }
}
