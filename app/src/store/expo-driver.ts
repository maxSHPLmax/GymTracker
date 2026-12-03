/** SqlDriver over expo-sqlite: SQLite on Android, SQLite in WebAssembly in the browser. */
import * as SQLite from 'expo-sqlite';

import type { SqlDriver, SqlValue } from './driver';

export const DATABASE_NAME = 'gymtracker.db';

export async function openExpoDriver(name: string = DATABASE_NAME): Promise<SqlDriver> {
  const db = await SQLite.openDatabaseAsync(name);
  await db.execAsync('PRAGMA foreign_keys = ON;');
  return {
    exec: (sql) => db.execAsync(sql),
    run: async (sql, params: SqlValue[] = []) => {
      const r = await db.runAsync(sql, params);
      return { changes: r.changes };
    },
    all: (sql, params: SqlValue[] = []) => db.getAllAsync(sql, params),
    first: (sql, params: SqlValue[] = []) => db.getFirstAsync(sql, params),
    transaction: (fn) => db.withTransactionAsync(fn),
  };
}
