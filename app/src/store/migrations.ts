/**
 * Numbered migrations of the local store. The schema version is SQLite's PRAGMA user_version.
 * Rules: never edit a migration that has shipped; add the next number instead.
 * Every synced table has a UUID primary key, updated_at and deleted_at (soft delete), so sync (U5)
 * can be added without a rewrite. Times are ISO 8601 UTC strings.
 */
import type { SqlDriver } from './driver';

export interface Migration {
  version: number;
  name: string;
  sql: string;
}

const SYNC_COLUMNS = `
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT`;

export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: 'initial tables',
    sql: `
CREATE TABLE exercise (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  muscle_group TEXT,
  equipment TEXT,
  kind TEXT NOT NULL DEFAULT 'weight_reps' CHECK (kind IN ('weight_reps', 'reps', 'time')),
  is_custom INTEGER NOT NULL DEFAULT 0,${SYNC_COLUMNS}
);
CREATE TABLE workout (
  id TEXT PRIMARY KEY NOT NULL,
  started_at TEXT NOT NULL,
  ended_at TEXT,
  notes TEXT,
  source_workout_id TEXT,${SYNC_COLUMNS}
);
CREATE TABLE workout_exercise (
  id TEXT PRIMARY KEY NOT NULL,
  workout_id TEXT NOT NULL REFERENCES workout(id),
  exercise_id TEXT NOT NULL REFERENCES exercise(id),
  position INTEGER NOT NULL,
  notes TEXT,${SYNC_COLUMNS}
);
CREATE TABLE "set" (
  id TEXT PRIMARY KEY NOT NULL,
  workout_exercise_id TEXT NOT NULL REFERENCES workout_exercise(id),
  position INTEGER NOT NULL,
  weight_kg REAL,
  reps INTEGER,
  duration_s INTEGER,
  done INTEGER NOT NULL DEFAULT 0,${SYNC_COLUMNS}
);
CREATE TABLE settings (
  id TEXT PRIMARY KEY NOT NULL,
  key TEXT NOT NULL UNIQUE,
  value TEXT,${SYNC_COLUMNS}
);
CREATE INDEX workout_exercise_workout ON workout_exercise(workout_id);
CREATE INDEX set_workout_exercise ON "set"(workout_exercise_id);
CREATE INDEX workout_started ON workout(started_at);
`,
  },
];

export const LATEST_VERSION = MIGRATIONS[MIGRATIONS.length - 1].version;

export class NewerSchemaError extends Error {}

export async function schemaVersion(db: SqlDriver): Promise<number> {
  const row = await db.first<{ user_version: number }>('PRAGMA user_version');
  return row?.user_version ?? 0;
}

/**
 * Brings the database up to `target` (default: the newest). Each migration runs in its own
 * transaction together with the version bump, so a failed step leaves the previous version intact.
 */
export async function migrate(
  db: SqlDriver,
  migrations: Migration[] = MIGRATIONS,
  target: number = migrations[migrations.length - 1]?.version ?? 0,
): Promise<number> {
  let current = await schemaVersion(db);
  const newest = migrations[migrations.length - 1]?.version ?? 0;
  if (current > newest) {
    throw new NewerSchemaError(
      `The local database is at schema ${current}, newer than this app (${newest}). Update the app.`,
    );
  }
  for (const m of migrations) {
    if (m.version <= current || m.version > target) continue;
    if (m.version !== current + 1) throw new Error(`Migration ${current + 1} is missing.`);
    await db.transaction(async () => {
      await db.exec(m.sql);
      await db.exec(`PRAGMA user_version = ${m.version}`);
    });
    current = m.version;
  }
  return current;
}
