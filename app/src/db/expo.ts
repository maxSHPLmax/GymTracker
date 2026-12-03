import * as SQLite from 'expo-sqlite';
import { migrate } from './migrate';
import type { SqlDb, SqlValue } from './types';

function adapt(db: SQLite.SQLiteDatabase): SqlDb {
  return {
    exec: (sql) => db.execAsync(sql),
    run: async (sql, params = []) => {
      await db.runAsync(sql, params as SQLite.SQLiteBindValue[]);
    },
    all: <T,>(sql: string, params: SqlValue[] = []) => db.getAllAsync<T & Record<string, unknown>>(sql, params as SQLite.SQLiteBindValue[]) as Promise<T[]>,
  };
}

let opened: Promise<{ db: SqlDb; version: number }> | undefined;

/** Open the local database once, apply migrations, and return it with its schema version. */
export function openLocalDb() {
  if (!opened) {
    opened = (async () => {
      const raw = await SQLite.openDatabaseAsync('gymtracker.db');
      const db = adapt(raw);
      const version = await migrate(db);
      return { db, version };
    })();
  }
  return opened;
}
