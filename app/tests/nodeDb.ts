import { DatabaseSync } from 'node:sqlite';
import type { SqlDb, SqlValue } from '../src/db/types';

/** A SqlDb over Node's built-in SQLite, for tests. Pass a file path to test a restart. */
export function nodeDb(path = ':memory:'): SqlDb & { close(): void } {
  const db = new DatabaseSync(path);
  return {
    exec: async (sql) => { db.exec(sql); },
    run: async (sql, params = []) => { db.prepare(sql).run(...(params as SqlValue[])); },
    all: async <T,>(sql: string, params: SqlValue[] = []) => db.prepare(sql).all(...params) as T[],
    close: () => db.close(),
  };
}
