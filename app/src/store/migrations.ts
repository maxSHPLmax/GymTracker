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
  /**
   * The migration rebuilds a table that other tables point at (SQLite cannot change a CHECK in
   * place). Foreign keys are switched off around its transaction, as SQLite's docs prescribe, and
   * checked before the commit.
   */
  rebuildsTables?: boolean;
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
  {
    // U1 (D22): warm-up sets are a set type and are left out of volume; a visit has a name.
    version: 2,
    name: 'set type and workout name',
    sql: `
ALTER TABLE "set" ADD COLUMN set_type TEXT NOT NULL DEFAULT 'normal' CHECK (set_type IN ('normal', 'warm_up'));
ALTER TABLE workout ADD COLUMN name TEXT;
`,
  },
  {
    // U1 (D22): about 30 common exercises, so Add exercise is usable before the library (U3).
    // Fixed UUIDs, so every device has the same rows and sync (U5) does not duplicate them.
    version: 3,
    name: 'built-in exercises',
    sql: `
INSERT INTO exercise (id, name, muscle_group, is_custom, created_at, updated_at)
SELECT v.column1, v.column2, v.column3, 0, '2026-12-03T00:00:00.000Z', '2026-12-03T00:00:00.000Z'
FROM (VALUES
  ('d2439900-8cd4-48d5-ac54-58d8386221d6', 'Bench press', 'Chest'),
  ('d3ef50ae-9ff4-45fe-9aad-c1182d2bd883', 'Incline bench press', 'Chest'),
  ('6c22e33b-ae93-4b50-a312-d75e7ef3ee3e', 'Dumbbell bench press', 'Chest'),
  ('c3c08420-9298-4bf4-bc9d-7d59e4972233', 'Chest fly', 'Chest'),
  ('0f8cf0d0-e938-43ea-b2d7-2e79c7d0b419', 'Dips', 'Chest'),
  ('dfa6760f-5d0f-4c89-99e8-9de66cdff5b2', 'Push-up', 'Chest'),
  ('70a8f3b9-7670-4891-a5a0-f60af64e6bbb', 'Pull-up', 'Back'),
  ('9bce24e3-af89-46e9-b876-735f6cc9e28c', 'Chin-up', 'Back'),
  ('1ffa721c-b490-46de-8f99-a1fcdfff8066', 'Lat pulldown', 'Back'),
  ('528df241-e3d1-4e0e-9a8e-0f4bfd242972', 'Barbell row', 'Back'),
  ('c298c046-d60b-45cb-b40f-1392fa6f7956', 'Dumbbell row', 'Back'),
  ('876916a6-6aa4-4af3-99d5-4748967a9ceb', 'Seated cable row', 'Back'),
  ('684f588e-5d70-4886-a517-fc0af41d72ee', 'Deadlift', 'Back'),
  ('3cec901b-c35a-438e-a0b5-78d993826fff', 'Overhead press', 'Shoulders'),
  ('9d34611d-7792-4677-8662-f6c2c79c1cb6', 'Dumbbell shoulder press', 'Shoulders'),
  ('15618099-fc9e-46b6-8f70-f668656d594c', 'Lateral raise', 'Shoulders'),
  ('58a84371-77cc-4595-bdcf-ccd7fb4bb0bd', 'Face pull', 'Shoulders'),
  ('f69e49b3-c8d1-41bc-a418-d105ba88a7c5', 'Barbell curl', 'Arms'),
  ('9f0725d0-5b2e-4b4e-948b-5b6a832a323c', 'Dumbbell curl', 'Arms'),
  ('59e5e7d6-d717-4b89-9ba7-96b94ce24e67', 'Hammer curl', 'Arms'),
  ('af60cca1-1a50-4da9-bd7e-5708bbb174d5', 'Triceps pushdown', 'Arms'),
  ('ce09a259-42be-4cdc-81b2-88179cfeb62d', 'Skull crusher', 'Arms'),
  ('653e6cb0-5533-4ccf-8403-6875699b9893', 'Squat', 'Legs'),
  ('41f2af9e-41f0-49dc-a074-2320f239de33', 'Front squat', 'Legs'),
  ('17804450-cfe1-40c7-a9c8-28a080754e76', 'Leg press', 'Legs'),
  ('30fc3a37-b665-4256-9846-423e3f93e669', 'Romanian deadlift', 'Legs'),
  ('80a7f973-973f-494f-be99-9ea204ce47a8', 'Leg curl', 'Legs'),
  ('3d82fc1c-70e6-447b-9da1-17dcc383cbcc', 'Leg extension', 'Legs'),
  ('d613b0d1-39ae-48a2-8b29-42230f60d357', 'Calf raise', 'Legs'),
  ('baba558c-e418-49c2-8fc1-8abefe18d973', 'Hanging leg raise', 'Core')
) AS v;
`,
  },
  {
    // U6 (D23): one plan per weekday (a workout or a rest day) with target sets. A workout copied
    // from a plan waits in status 'ready' until Start; plan_day_id says which weekday it came from.
    version: 4,
    name: 'week plan',
    sql: `
CREATE TABLE plan_day (
  id TEXT PRIMARY KEY NOT NULL,
  weekday INTEGER NOT NULL CHECK (weekday BETWEEN 1 AND 7),
  name TEXT,
  is_rest INTEGER NOT NULL DEFAULT 0,${SYNC_COLUMNS}
);
CREATE TABLE plan_exercise (
  id TEXT PRIMARY KEY NOT NULL,
  plan_day_id TEXT NOT NULL REFERENCES plan_day(id),
  exercise_id TEXT NOT NULL REFERENCES exercise(id),
  position INTEGER NOT NULL,${SYNC_COLUMNS}
);
CREATE TABLE plan_set (
  id TEXT PRIMARY KEY NOT NULL,
  plan_exercise_id TEXT NOT NULL REFERENCES plan_exercise(id),
  position INTEGER NOT NULL,
  set_type TEXT NOT NULL DEFAULT 'normal' CHECK (set_type IN ('normal', 'warm_up')),
  weight_kg REAL,
  reps INTEGER,${SYNC_COLUMNS}
);
CREATE INDEX plan_day_weekday ON plan_day(weekday);
CREATE INDEX plan_exercise_day ON plan_exercise(plan_day_id);
CREATE INDEX plan_set_exercise ON plan_set(plan_exercise_id);
ALTER TABLE workout ADD COLUMN status TEXT NOT NULL DEFAULT 'started' CHECK (status IN ('ready', 'started'));
ALTER TABLE workout ADD COLUMN plan_day_id TEXT;
`,
  },
  {
    // U2 (D26): each exercise has its own rest time in seconds; empty means the default (90 s).
    version: 5,
    name: 'rest time per exercise',
    sql: `
ALTER TABLE exercise ADD COLUMN rest_s INTEGER CHECK (rest_s IS NULL OR rest_s BETWEEN 15 AND 300);
`,
  },
  {
    // U3 (D32): a built-in exercise can be hidden (not deleted, so history stays whole); planned
    // sets of timed exercises keep a duration; the built-in exercises get their equipment, Push-up
    // becomes reps only and Plank (time) is added, only if no exercise has that name yet. Every
    // device makes the same change with the same fixed time (one second after the seed rows, or
    // the row's own later edit), so a row from the server never undoes it and nothing doubles.
    version: 6,
    name: 'exercise library',
    sql: `
ALTER TABLE exercise ADD COLUMN hidden_at TEXT;
ALTER TABLE plan_set ADD COLUMN duration_s INTEGER;
UPDATE exercise SET
  equipment = CASE name
    WHEN 'Bench press' THEN 'barbell'
    WHEN 'Incline bench press' THEN 'barbell'
    WHEN 'Barbell row' THEN 'barbell'
    WHEN 'Deadlift' THEN 'barbell'
    WHEN 'Overhead press' THEN 'barbell'
    WHEN 'Barbell curl' THEN 'barbell'
    WHEN 'Skull crusher' THEN 'barbell'
    WHEN 'Squat' THEN 'barbell'
    WHEN 'Front squat' THEN 'barbell'
    WHEN 'Romanian deadlift' THEN 'barbell'
    WHEN 'Dumbbell bench press' THEN 'dumbbell'
    WHEN 'Chest fly' THEN 'dumbbell'
    WHEN 'Dumbbell row' THEN 'dumbbell'
    WHEN 'Dumbbell shoulder press' THEN 'dumbbell'
    WHEN 'Lateral raise' THEN 'dumbbell'
    WHEN 'Dumbbell curl' THEN 'dumbbell'
    WHEN 'Hammer curl' THEN 'dumbbell'
    WHEN 'Lat pulldown' THEN 'cable'
    WHEN 'Seated cable row' THEN 'cable'
    WHEN 'Face pull' THEN 'cable'
    WHEN 'Triceps pushdown' THEN 'cable'
    WHEN 'Leg press' THEN 'machine'
    WHEN 'Leg curl' THEN 'machine'
    WHEN 'Leg extension' THEN 'machine'
    WHEN 'Calf raise' THEN 'machine'
    WHEN 'Dips' THEN 'body_weight'
    WHEN 'Push-up' THEN 'body_weight'
    WHEN 'Pull-up' THEN 'body_weight'
    WHEN 'Chin-up' THEN 'body_weight'
    WHEN 'Hanging leg raise' THEN 'body_weight'
  END,
  kind = CASE WHEN name = 'Push-up' THEN 'reps' ELSE kind END,
  updated_at = max(updated_at, '2026-12-03T00:00:01.000Z')
WHERE is_custom = 0 AND equipment IS NULL AND name IN ('Bench press', 'Incline bench press', 'Barbell row', 'Deadlift', 'Overhead press', 'Barbell curl', 'Skull crusher', 'Squat', 'Front squat', 'Romanian deadlift', 'Dumbbell bench press', 'Chest fly', 'Dumbbell row', 'Dumbbell shoulder press', 'Lateral raise', 'Dumbbell curl', 'Hammer curl', 'Lat pulldown', 'Seated cable row', 'Face pull', 'Triceps pushdown', 'Leg press', 'Leg curl', 'Leg extension', 'Calf raise', 'Dips', 'Push-up', 'Pull-up', 'Chin-up', 'Hanging leg raise');
INSERT INTO exercise (id, name, muscle_group, equipment, kind, is_custom, created_at, updated_at)
SELECT '05837910-cad9-4556-903b-e65bf122bdaf', 'Plank', 'Core', 'body_weight', 'time', 0, '2026-12-03T00:00:00.000Z', '2026-12-03T00:00:00.000Z'
WHERE NOT EXISTS (SELECT 1 FROM exercise WHERE lower(name) = 'plank' AND deleted_at IS NULL)
  AND NOT EXISTS (SELECT 1 FROM exercise WHERE id = '05837910-cad9-4556-903b-e65bf122bdaf');
`,
  },
  {
    // U9 (D37): cardio. The exercise kind 'cardio' needs a new CHECK, so the exercise table is
    // rebuilt with the same columns and rows. Sets and planned sets get distance, speed and level
    // (only what was typed is stored). Nine built-in cardio exercises with fixed ids and a fixed
    // time, each only if no live exercise has that name yet.
    version: 7,
    name: 'cardio',
    rebuildsTables: true,
    sql: `
CREATE TABLE exercise_u9 (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  muscle_group TEXT,
  equipment TEXT,
  kind TEXT NOT NULL DEFAULT 'weight_reps' CHECK (kind IN ('weight_reps', 'reps', 'time', 'cardio')),
  is_custom INTEGER NOT NULL DEFAULT 0,${SYNC_COLUMNS},
  rest_s INTEGER CHECK (rest_s IS NULL OR rest_s BETWEEN 15 AND 300),
  hidden_at TEXT
);
INSERT INTO exercise_u9 (id, name, muscle_group, equipment, kind, is_custom, created_at, updated_at, deleted_at, rest_s, hidden_at)
SELECT id, name, muscle_group, equipment, kind, is_custom, created_at, updated_at, deleted_at, rest_s, hidden_at FROM exercise;
DROP TABLE exercise;
ALTER TABLE exercise_u9 RENAME TO exercise;
ALTER TABLE "set" ADD COLUMN distance_m REAL;
ALTER TABLE "set" ADD COLUMN speed_kmh REAL;
ALTER TABLE "set" ADD COLUMN level REAL;
ALTER TABLE plan_set ADD COLUMN distance_m REAL;
ALTER TABLE plan_set ADD COLUMN speed_kmh REAL;
ALTER TABLE plan_set ADD COLUMN level REAL;
INSERT INTO exercise (id, name, muscle_group, equipment, kind, is_custom, created_at, updated_at)
SELECT v.column1, v.column2, 'Cardio', v.column3, 'cardio', 0, '2026-12-03T00:00:00.000Z', '2026-12-03T00:00:00.000Z'
FROM (VALUES
  ('bc57da64-0c01-4d1a-bd8d-a6db0080fd99', 'Running (treadmill)', 'treadmill'),
  ('f4afbf90-c310-4d5e-879e-10ef384785b6', 'Running (outdoors)', 'outdoors'),
  ('a17675bc-abc9-400a-9bf8-2623975dd296', 'Walking (incline)', 'treadmill'),
  ('254fdecf-7bd0-45f6-b60d-2f631de1e8cd', 'Stair stepper', 'stair_stepper'),
  ('29ec7194-63b2-4087-8dfd-3edcd896774c', 'Exercise bike', 'exercise_bike'),
  ('e4a4640d-5236-47df-93d7-66277060b622', 'Rowing machine', 'rowing_machine'),
  ('ea84930b-751f-4ae5-8129-fb4f6e19ca69', 'Elliptical', 'elliptical'),
  ('1ca47388-cf57-4c05-8e71-a2fcae79a92a', 'Jump rope', 'other'),
  ('42836751-81eb-4a7c-b57c-08a1c7b65a45', 'Swimming', 'other')
) AS v
WHERE NOT EXISTS (SELECT 1 FROM exercise e WHERE lower(e.name) = lower(v.column2) AND e.deleted_at IS NULL)
  AND NOT EXISTS (SELECT 1 FROM exercise e WHERE e.id = v.column1);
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
    if (m.rebuildsTables) await db.exec('PRAGMA foreign_keys = OFF');
    try {
      await db.transaction(async () => {
        await db.exec(m.sql);
        if (m.rebuildsTables) {
          const broken = await db.all('PRAGMA foreign_key_check');
          if (broken.length) throw new Error(`Migration ${m.version} broke ${broken.length} links between tables.`);
        }
        await db.exec(`PRAGMA user_version = ${m.version}`);
      });
    } finally {
      if (m.rebuildsTables) await db.exec('PRAGMA foreign_keys = ON');
    }
    current = m.version;
  }
  return current;
}
