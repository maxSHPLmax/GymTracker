import { migrations, latestVersion } from './migrations';
import type { SqlDb } from './types';

export async function getSchemaVersion(db: SqlDb): Promise<number> {
  const rows = await db.all<{ user_version: number }>('PRAGMA user_version');
  return Number(rows[0]?.user_version ?? 0);
}

/**
 * Apply every migration newer than the stored schema version, each in one transaction.
 * Safe to call on every start. Refuses a database from a newer app.
 */
export async function migrate(db: SqlDb): Promise<number> {
  await db.exec('PRAGMA foreign_keys = ON');
  const current = await getSchemaVersion(db);
  if (current > latestVersion) {
    throw new Error(`Database schema ${current} is newer than this app (${latestVersion}). Update the app.`);
  }
  for (const m of migrations) {
    if (m.version <= current) continue;
    await db.exec('BEGIN');
    try {
      await db.exec(m.sql);
      await db.exec(`PRAGMA user_version = ${m.version}`);
      await db.exec('COMMIT');
    } catch (e) {
      await db.exec('ROLLBACK');
      throw e;
    }
  }
  return getSchemaVersion(db);
}
