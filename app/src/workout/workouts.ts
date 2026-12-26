/**
 * U1 workout logic over the local store: start and resume, exercises and sets, previous values,
 * finish, repeat last, soft delete, and the numbers shown on Home. No UI code here.
 * Rules (D22): empty weight means body weight; negative weight is a counterweight; warm-up sets
 * and negative or empty weights add nothing to volume.
 */
import { exerciseName, tr } from '@/i18n';
import type { Store, SyncedRow } from '@/store/store';

export type SetType = 'normal' | 'warm_up';
/** U6: a workout copied from the plan is 'ready' until Start; every other workout is 'started'. */
export type WorkoutStatus = 'ready' | 'started';

export interface Workout extends SyncedRow {
  name: string | null;
  started_at: string;
  ended_at: string | null;
  notes: string | null;
  source_workout_id: string | null;
  status: WorkoutStatus;
  plan_day_id: string | null;
}

export interface Exercise extends SyncedRow {
  name: string;
  muscle_group: string | null;
  equipment: string | null;
  kind: string;
  is_custom: number;
  /** U2 (D26): rest time in seconds; null means DEFAULT_REST_S. */
  rest_s: number | null;
}

export interface WorkoutExercise extends SyncedRow {
  workout_id: string;
  exercise_id: string;
  position: number;
  notes: string | null;
}

export interface WorkoutSet extends SyncedRow {
  workout_exercise_id: string;
  position: number;
  weight_kg: number | null;
  reps: number | null;
  duration_s: number | null;
  /** U9 cardio: as typed; a value calculated from the other two is never stored. */
  distance_m: number | null;
  speed_kmh: number | null;
  level: number | null;
  done: number;
  set_type: SetType;
}

export interface PreviousValue {
  weight_kg: number | null;
  reps: number | null;
  /** U3: timed exercises (plank). */
  duration_s?: number | null;
  /** U9: cardio. */
  distance_m?: number | null;
  speed_kmh?: number | null;
  level?: number | null;
}

export interface SetView extends WorkoutSet {
  /** Values of the matching set in the last finished visit with this exercise. */
  previous: PreviousValue | null;
}

export interface ExerciseBlock {
  item: WorkoutExercise;
  exercise: Exercise;
  sets: SetView[];
}

export interface WorkoutTree {
  workout: Workout;
  exercises: ExerciseBlock[];
}

/** Shown for a workout without a name; never stored, so it follows the language (U13). */
export function workoutName(name: string | null | undefined): string {
  return name || tr().workoutName;
}
/** U10 (D39): visits a week, a synced setting from 1 to 7; 3 until it is set (D22). */
export const DEFAULT_WEEKLY_GOAL = 3;
export const MIN_WEEKLY_GOAL = 1;
export const MAX_WEEKLY_GOAL = 7;
export const WEEKLY_GOAL_KEY = 'weekly_goal';

export function clampWeeklyGoal(n: number): number {
  return Math.min(MAX_WEEKLY_GOAL, Math.max(MIN_WEEKLY_GOAL, Math.round(n)));
}

/** The stored goal; a missing or bad value gives the default. */
export async function getWeeklyGoal(store: Store): Promise<number> {
  const n = Number(await store.getSetting(WEEKLY_GOAL_KEY));
  return Number.isFinite(n) && n > 0 ? clampWeeklyGoal(n) : DEFAULT_WEEKLY_GOAL;
}

export async function setWeeklyGoal(store: Store, goal: number): Promise<void> {
  await store.setSetting(WEEKLY_GOAL_KEY, String(clampWeeklyGoal(goal)));
}

// ---------- numbers ----------

export function setVolume(s: Pick<WorkoutSet, 'done' | 'set_type' | 'weight_kg' | 'reps'>): number {
  if (!s.done || s.set_type === 'warm_up' || !s.reps || s.reps < 0) return 0;
  const kg = s.weight_kg ?? 0;
  return kg > 0 ? kg * s.reps : 0;
}

/** Done working sets: warm-ups are not counted. */
export function countsAsSet(s: Pick<WorkoutSet, 'done' | 'set_type'>): boolean {
  return !!s.done && s.set_type !== 'warm_up';
}

/** A value was typed: kg, reps, a time (U3) or a cardio value (U9). */
function hasValues(s: Partial<Pick<WorkoutSet, 'weight_kg' | 'reps' | 'duration_s' | 'distance_m' | 'speed_kmh' | 'level'>>): boolean {
  return [s.weight_kg, s.reps, s.duration_s, s.distance_m, s.speed_kmh, s.level].some((v) => v !== null && v !== undefined);
}

// ---------- reads ----------

const LIVE = 'deleted_at IS NULL';

export function activeWorkout(store: Store): Promise<Workout | null> {
  return store.selectOne<Workout>(
    `SELECT * FROM workout WHERE ended_at IS NULL AND ${LIVE} ORDER BY started_at DESC LIMIT 1`,
  );
}

export function lastFinishedWorkout(store: Store): Promise<Workout | null> {
  return store.selectOne<Workout>(
    `SELECT * FROM workout WHERE ended_at IS NOT NULL AND ${LIVE} ORDER BY started_at DESC LIMIT 1`,
  );
}

export function liveSets(store: Store, workoutExerciseId: string): Promise<WorkoutSet[]> {
  return store.select<WorkoutSet>(
    `SELECT * FROM "set" WHERE workout_exercise_id = ? AND ${LIVE} ORDER BY position, created_at`,
    [workoutExerciseId],
  );
}

export function liveItems(store: Store, workoutId: string): Promise<WorkoutExercise[]> {
  return store.select<WorkoutExercise>(
    `SELECT * FROM workout_exercise WHERE workout_id = ? AND ${LIVE} ORDER BY position, created_at`,
    [workoutId],
  );
}

/** Sets of the exercise in the last finished visit that had it (not the given visit, no deleted rows). */
export async function previousSets(store: Store, exerciseId: string, excludeWorkoutId?: string): Promise<WorkoutSet[]> {
  const item = await store.selectOne<{ id: string }>(
    `SELECT we.id FROM workout_exercise we JOIN workout w ON w.id = we.workout_id
     WHERE we.exercise_id = ? AND we.deleted_at IS NULL AND w.deleted_at IS NULL
       AND w.ended_at IS NOT NULL AND w.id <> ?
       AND EXISTS (SELECT 1 FROM "set" s WHERE s.workout_exercise_id = we.id AND s.deleted_at IS NULL)
     ORDER BY w.started_at DESC, we.position LIMIT 1`,
    [exerciseId, excludeWorkoutId ?? ''],
  );
  return item ? liveSets(store, item.id) : [];
}

/** Matches warm-up to warm-up and working set to working set, by their order within each type. */
export function attachPrevious(sets: WorkoutSet[], previous: WorkoutSet[]): SetView[] {
  const byType: Record<SetType, WorkoutSet[]> = {
    normal: previous.filter((p) => p.set_type !== 'warm_up'),
    warm_up: previous.filter((p) => p.set_type === 'warm_up'),
  };
  const seen: Record<SetType, number> = { normal: 0, warm_up: 0 };
  return sets.map((s) => {
    const type: SetType = s.set_type === 'warm_up' ? 'warm_up' : 'normal';
    const p = byType[type][seen[type]++];
    return {
      ...s,
      previous: p
        ? { weight_kg: p.weight_kg, reps: p.reps, duration_s: p.duration_s, distance_m: p.distance_m, speed_kmh: p.speed_kmh, level: p.level }
        : null,
    };
  });
}

export async function loadWorkout(store: Store, workoutId: string): Promise<WorkoutTree | null> {
  const workout = await store.get<Workout>('workout', workoutId);
  if (!workout) return null;
  const exercises: ExerciseBlock[] = [];
  for (const item of await liveItems(store, workoutId)) {
    const exercise = await store.get<Exercise>('exercise', item.exercise_id, true);
    if (!exercise) continue;
    const sets = await liveSets(store, item.id);
    const previous = await previousSets(store, item.exercise_id, workoutId);
    exercises.push({ item, exercise, sets: attachPrevious(sets, previous) });
  }
  return { workout, exercises };
}

export function searchExercises(store: Store, text: string): Promise<Exercise[]> {
  const q = `%${text.trim().replace(/[\\%_]/g, (c) => '\\' + c)}%`;
  return store.select<Exercise>(
    `SELECT * FROM exercise WHERE ${LIVE} AND name LIKE ? ESCAPE '\\' ORDER BY name COLLATE NOCASE`,
    [q],
  );
}

// ---------- writes ----------

/** Returns the unfinished workout if there is one; otherwise starts a new one. */
export async function startWorkout(store: Store): Promise<Workout> {
  const open = await activeWorkout(store);
  if (open) return open;
  return store.insert<Workout>('workout', { started_at: store.now().toISOString(), name: null });
}

export async function renameWorkout(store: Store, workoutId: string, name: string): Promise<void> {
  await store.update('workout', workoutId, { name: name.trim() || null });
}

async function nextPosition(store: Store, table: 'workout_exercise' | 'set', column: string, parentId: string) {
  const row = await store.selectOne<{ p: number | null }>(
    `SELECT MAX(position) AS p FROM "${table}" WHERE ${column} = ? AND ${LIVE}`,
    [parentId],
  );
  return (row?.p ?? 0) + 1;
}

async function addEmptySets(store: Store, workoutExerciseId: string, types: SetType[]) {
  let position = 1;
  for (const set_type of types) {
    await store.insert('set', { workout_exercise_id: workoutExerciseId, position: position++, set_type, done: 0 });
  }
}

/** Adds an exercise with as many empty sets as it had last time (one set if it is new). */
export async function addExercise(store: Store, workoutId: string, exerciseId: string): Promise<WorkoutExercise> {
  const position = await nextPosition(store, 'workout_exercise', 'workout_id', workoutId);
  const item = await store.insert<WorkoutExercise>('workout_exercise', {
    workout_id: workoutId,
    exercise_id: exerciseId,
    position,
  });
  const previous = await previousSets(store, exerciseId, workoutId);
  await addEmptySets(store, item.id, previous.length ? previous.map((p) => p.set_type) : ['normal']);
  return item;
}

export async function createExercise(store: Store, name: string): Promise<Exercise> {
  const clean = name.trim();
  if (!clean) throw new Error(tr().library.needsName);
  return store.insert<Exercise>('exercise', { name: clean, is_custom: 1 });
}

export async function addSet(store: Store, workoutExerciseId: string, setType: SetType = 'normal'): Promise<WorkoutSet> {
  const position = await nextPosition(store, 'set', 'workout_exercise_id', workoutExerciseId);
  return store.insert<WorkoutSet>('set', { workout_exercise_id: workoutExerciseId, position, set_type: setType, done: 0 });
}

export interface SetPatch {
  weight_kg?: number | null;
  reps?: number | null;
  duration_s?: number | null;
  distance_m?: number | null;
  speed_kmh?: number | null;
  level?: number | null;
  done?: boolean;
  set_type?: SetType;
}

export async function updateSet(store: Store, setId: string, patch: SetPatch): Promise<void> {
  const values: Record<string, string | number | null> = {};
  if ('weight_kg' in patch) values.weight_kg = patch.weight_kg ?? null;
  if ('reps' in patch) values.reps = patch.reps ?? null;
  if ('duration_s' in patch) values.duration_s = patch.duration_s ?? null;
  if ('distance_m' in patch) values.distance_m = patch.distance_m ?? null;
  if ('speed_kmh' in patch) values.speed_kmh = patch.speed_kmh ?? null;
  if ('level' in patch) values.level = patch.level ?? null;
  if (patch.done !== undefined) values.done = patch.done ? 1 : 0;
  if (patch.set_type) values.set_type = patch.set_type;
  if (Object.keys(values).length) await store.update('set', setId, values);
}

export async function removeSet(store: Store, setId: string): Promise<void> {
  await store.softDelete('set', setId);
}

export async function removeExercise(store: Store, workoutExerciseId: string): Promise<void> {
  await store.transaction(async () => {
    for (const s of await liveSets(store, workoutExerciseId)) await store.softDelete('set', s.id);
    await store.softDelete('workout_exercise', workoutExerciseId);
  });
}

/** Soft delete of the visit and everything in it. */
export async function deleteWorkout(store: Store, workoutId: string): Promise<void> {
  await store.transaction(async () => {
    for (const item of await liveItems(store, workoutId)) {
      for (const s of await liveSets(store, item.id)) await store.softDelete('set', s.id);
      await store.softDelete('workout_exercise', item.id);
    }
    await store.softDelete('workout', workoutId);
  });
}

/**
 * True when nothing was logged. In a workout from the plan the values are targets, so only a done
 * mark counts; otherwise a value or a done mark does.
 */
export function isEmptyWorkout(tree: WorkoutTree): boolean {
  const fromPlan = !!tree.workout.plan_day_id;
  return tree.exercises.every((b) => b.sets.every((s) => !s.done && (fromPlan || !hasValues(s))));
}

/** U6: starts a ready workout; its time counts from now. */
export async function startReadyWorkout(store: Store, workoutId: string): Promise<void> {
  await store.update('workout', workoutId, { status: 'started', started_at: store.now().toISOString() });
}

/**
 * Ends the visit. Sets that are not done and have no values are removed, and so are exercises
 * left without sets. In a workout from the plan (U6) the values are targets, so every set that is
 * not done is removed.
 */
export async function finishWorkout(store: Store, workoutId: string): Promise<void> {
  const workout = await store.get<Workout>('workout', workoutId);
  const fromPlan = !!workout?.plan_day_id;
  await store.transaction(async () => {
    for (const item of await liveItems(store, workoutId)) {
      const sets = await liveSets(store, item.id);
      let kept = 0;
      for (const s of sets) {
        if (!s.done && (fromPlan || !hasValues(s))) await store.softDelete('set', s.id);
        else kept++;
      }
      if (!kept) await store.softDelete('workout_exercise', item.id);
    }
    await store.update('workout', workoutId, { ended_at: store.now().toISOString() });
  });
}

/**
 * D7: a new visit with the exercises of the newest finished visit, in the same order, with empty
 * sets of the same types. Returns the unfinished workout instead when one exists.
 */
export async function repeatLastWorkout(store: Store): Promise<Workout | null> {
  const open = await activeWorkout(store);
  if (open) return open;
  const last = await lastFinishedWorkout(store);
  return last ? copyWorkout(store, last) : null;
}

/** U4: "Repeat this workout" for any visit; same rules as repeat last. */
export async function repeatWorkout(store: Store, workoutId: string): Promise<Workout | null> {
  const open = await activeWorkout(store);
  if (open) return open;
  const source = await store.get<Workout>('workout', workoutId);
  return source ? copyWorkout(store, source) : null;
}

async function copyWorkout(store: Store, last: Workout): Promise<Workout | null> {
  const items = await liveItems(store, last.id);
  let created: Workout | null = null;
  await store.transaction(async () => {
    created = await store.insert<Workout>('workout', {
      started_at: store.now().toISOString(),
      name: last.name,
      source_workout_id: last.id,
    });
    let position = 1;
    for (const item of items) {
      const sets = await liveSets(store, item.id);
      const copy = await store.insert<WorkoutExercise>('workout_exercise', {
        workout_id: created.id,
        exercise_id: item.exercise_id,
        position: position++,
      });
      await addEmptySets(store, copy.id, sets.length ? sets.map((s) => s.set_type) : ['normal']);
    }
  });
  return created;
}

// ---------- Home ----------

export interface VisitSummary {
  id: string;
  name: string;
  started_at: string;
  ended_at: string;
  durationMs: number;
  exerciseNames: string[];
  sets: number;
  volumeKg: number;
}

export async function summarize(store: Store, workout: Workout): Promise<VisitSummary> {
  const tree = await loadWorkout(store, workout.id);
  const all = tree?.exercises.flatMap((b) => b.sets) ?? [];
  const end = workout.ended_at ?? store.now().toISOString();
  return {
    id: workout.id,
    name: workoutName(workout.name),
    started_at: workout.started_at,
    ended_at: end,
    durationMs: Math.max(0, Date.parse(end) - Date.parse(workout.started_at)),
    exerciseNames: tree?.exercises.map((b) => exerciseName(b.exercise)) ?? [],
    sets: all.filter(countsAsSet).length,
    volumeKg: all.reduce((sum, s) => sum + setVolume(s), 0),
  };
}

export async function recentVisits(store: Store, limit = 5): Promise<VisitSummary[]> {
  const rows = await store.select<Workout>(
    `SELECT * FROM workout WHERE ended_at IS NOT NULL AND ${LIVE} ORDER BY started_at DESC LIMIT ?`,
    [limit],
  );
  const out: VisitSummary[] = [];
  for (const w of rows) out.push(await summarize(store, w));
  return out;
}

/** Monday 00:00 local time of the week that contains `now`. */
export function weekStart(now: Date): Date {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const day = (d.getDay() + 6) % 7; // Monday = 0
  d.setDate(d.getDate() - day);
  return d;
}

export interface WeekSummary {
  visits: number;
  goal: number;
  timeMs: number;
  sets: number;
  /** Monday to Sunday: whether a visit started that day; `today` marks the current day. */
  days: { label: string; visited: boolean; today: boolean }[];
}

export async function weekSummary(store: Store): Promise<WeekSummary> {
  const now = store.now();
  const start = weekStart(now);
  const end = new Date(start);
  end.setDate(start.getDate() + 7);
  const rows = await store.select<Workout>(
    `SELECT * FROM workout WHERE ended_at IS NOT NULL AND ${LIVE} AND started_at >= ? AND started_at < ?`,
    [start.toISOString(), end.toISOString()],
  );
  const visited = new Set<number>();
  let timeMs = 0;
  let sets = 0;
  for (const w of rows) {
    const s = await summarize(store, w);
    timeMs += s.durationMs;
    sets += s.sets;
    visited.add((new Date(w.started_at).getDay() + 6) % 7);
  }
  const todayIndex = (now.getDay() + 6) % 7;
  return {
    visits: rows.length,
    goal: await getWeeklyGoal(store),
    timeMs,
    sets,
    days: tr().weekdayLetters.map((label, i) => ({ label, visited: visited.has(i), today: i === todayIndex })),
  };
}
