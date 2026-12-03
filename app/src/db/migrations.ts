export interface Migration {
  version: number;
  name: string;
  sql: string;
}

/**
 * Numbered migrations. Never edit a released migration; add a new one.
 * Every synced table has a UUID id, updated_at and deleted_at (soft delete) so that sync (U5) needs no rewrite.
 * Timestamps are ISO 8601 UTC strings.
 */
export const migrations: Migration[] = [
  {
    version: 1,
    name: 'initial schema',
    sql: `
      CREATE TABLE exercise (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        muscle_group TEXT,
        equipment TEXT,
        kind TEXT NOT NULL DEFAULT 'weight_reps',
        is_custom INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );
      CREATE TABLE workout (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT,
        started_at TEXT NOT NULL,
        ended_at TEXT,
        notes TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );
      CREATE TABLE workout_exercise (
        id TEXT PRIMARY KEY NOT NULL,
        workout_id TEXT NOT NULL REFERENCES workout(id),
        exercise_id TEXT NOT NULL REFERENCES exercise(id),
        position INTEGER NOT NULL,
        notes TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );
      CREATE TABLE workout_set (
        id TEXT PRIMARY KEY NOT NULL,
        workout_exercise_id TEXT NOT NULL REFERENCES workout_exercise(id),
        position INTEGER NOT NULL,
        weight_kg REAL,
        reps INTEGER,
        duration_s INTEGER,
        set_type TEXT NOT NULL DEFAULT 'normal',
        done INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );
      CREATE TABLE settings (
        key TEXT PRIMARY KEY NOT NULL,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX idx_workout_started ON workout(started_at);
      CREATE INDEX idx_workout_exercise_workout ON workout_exercise(workout_id);
      CREATE INDEX idx_workout_set_we ON workout_set(workout_exercise_id);
    `,
  },
];

export const latestVersion = migrations[migrations.length - 1].version;
