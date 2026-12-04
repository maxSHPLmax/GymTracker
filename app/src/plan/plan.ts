/**
 * U6 week plan (D23) over the local store: one plan per weekday that repeats every week, today's
 * workout copied from it in status 'ready', Start, and saving today's changes back to the plan.
 * Kg follows D22: empty is body weight, negative is a counterweight. No UI code here.
 */
import type { Store, SyncedRow } from '@/store/store';
import {
  Exercise,
  SetType,
  Workout,
  activeWorkout,
  liveItems,
  liveSets,
  previousSets,
} from '@/workout/workouts';

/** 1 = Monday ... 7 = Sunday. */
export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const WEEKDAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export interface PlanDay extends SyncedRow {
  weekday: number;
  name: string | null;
  is_rest: number;
}

export interface PlanExercise extends SyncedRow {
  plan_day_id: string;
  exercise_id: string;
  position: number;
}

export interface PlanSet extends SyncedRow {
  plan_exercise_id: string;
  position: number;
  set_type: SetType;
  weight_kg: number | null;
  reps: number | null;
  /** U3: target time of a timed exercise. */
  duration_s: number | null;
  /** U9: cardio targets. */
  distance_m: number | null;
  speed_kmh: number | null;
  level: number | null;
}

export interface PlanBlock {
  item: PlanExercise;
  exercise: Exercise;
  sets: PlanSet[];
}

export interface PlanDayTree {
  weekday: Weekday;
  day: PlanDay | null;
  exercises: PlanBlock[];
}

export interface PlanDaySummary {
  weekday: Weekday;
  day: PlanDay | null;
  /** A workout day with at least one exercise. */
  planned: boolean;
  isRest: boolean;
  name: string;
  exerciseNames: string[];
  sets: number;
  today: boolean;
}

export const DEFAULT_PLAN_NAME = 'Workout';
const LIVE = 'deleted_at IS NULL';

/** The values a planned set and a logged set share (types and targets, not the done mark). */
const SET_VALUES = ['set_type', 'weight_kg', 'reps', 'duration_s', 'distance_m', 'speed_kmh', 'level'] as const;

function setValues(s: Partial<Record<(typeof SET_VALUES)[number], string | number | null>>): Record<string, string | number | null> {
  const out: Record<string, string | number | null> = {};
  for (const k of SET_VALUES) out[k] = s[k] ?? (k === 'set_type' ? 'normal' : null);
  return out;
}

export function weekdayOf(d: Date): Weekday {
  return (((d.getDay() + 6) % 7) + 1) as Weekday;
}

export function planName(day: PlanDay | null): string {
  return day?.name?.trim() || DEFAULT_PLAN_NAME;
}

// ---------- reads ----------

export function getPlanDay(store: Store, weekday: number): Promise<PlanDay | null> {
  return store.selectOne<PlanDay>(
    `SELECT * FROM plan_day WHERE weekday = ? AND ${LIVE} ORDER BY created_at, id LIMIT 1`,
    [weekday],
  );
}

function planItems(store: Store, planDayId: string): Promise<PlanExercise[]> {
  return store.select<PlanExercise>(
    `SELECT * FROM plan_exercise WHERE plan_day_id = ? AND ${LIVE} ORDER BY position, created_at`,
    [planDayId],
  );
}

function planSets(store: Store, planExerciseId: string): Promise<PlanSet[]> {
  return store.select<PlanSet>(
    `SELECT * FROM plan_set WHERE plan_exercise_id = ? AND ${LIVE} ORDER BY position, created_at`,
    [planExerciseId],
  );
}

export async function loadPlanDay(store: Store, weekday: Weekday): Promise<PlanDayTree> {
  const day = await getPlanDay(store, weekday);
  const exercises: PlanBlock[] = [];
  if (day) {
    for (const item of await planItems(store, day.id)) {
      const exercise = await store.get<Exercise>('exercise', item.exercise_id, true);
      if (!exercise) continue;
      exercises.push({ item, exercise, sets: await planSets(store, item.id) });
    }
  }
  return { weekday, day, exercises };
}

export async function summarizeDay(store: Store, weekday: Weekday): Promise<PlanDaySummary> {
  const tree = await loadPlanDay(store, weekday);
  const isRest = !tree.day || !!tree.day.is_rest;
  return {
    weekday,
    day: tree.day,
    planned: !isRest && tree.exercises.length > 0,
    isRest,
    name: planName(tree.day),
    exerciseNames: tree.exercises.map((b) => b.exercise.name),
    sets: tree.exercises.reduce((n, b) => n + b.sets.length, 0),
    today: weekday === weekdayOf(store.now()),
  };
}

/** Monday to Sunday. */
export async function weekPlan(store: Store): Promise<PlanDaySummary[]> {
  const out: PlanDaySummary[] = [];
  for (let w = 1; w <= 7; w++) out.push(await summarizeDay(store, w as Weekday));
  return out;
}

/** Today's plan when today is a workout day with exercises; otherwise null. */
export async function todaysPlan(store: Store): Promise<PlanDaySummary | null> {
  const s = await summarizeDay(store, weekdayOf(store.now()));
  return s.planned ? s : null;
}

// ---------- plan edits ----------

/** The weekday's plan row; created as a workout day when it does not exist yet. */
export async function ensurePlanDay(store: Store, weekday: Weekday): Promise<PlanDay> {
  const day = await getPlanDay(store, weekday);
  if (day) return day;
  return store.insert<PlanDay>('plan_day', { weekday, name: null, is_rest: 0 });
}

/** Rest keeps the planned exercises, so switching back restores them. */
export async function setRestDay(store: Store, weekday: Weekday, rest: boolean): Promise<void> {
  const day = await ensurePlanDay(store, weekday);
  await store.update('plan_day', day.id, { is_rest: rest ? 1 : 0 });
}

export async function renamePlanDay(store: Store, weekday: Weekday, name: string): Promise<void> {
  const day = await ensurePlanDay(store, weekday);
  await store.update('plan_day', day.id, { name: name.trim() || null });
}

async function nextPosition(store: Store, table: 'plan_exercise' | 'plan_set', column: string, parentId: string) {
  const row = await store.selectOne<{ p: number | null }>(
    `SELECT MAX(position) AS p FROM ${table} WHERE ${column} = ? AND ${LIVE}`,
    [parentId],
  );
  return (row?.p ?? 0) + 1;
}

/**
 * Adds an exercise to the weekday's plan. Its target sets are the sets of the last finished visit
 * with that exercise (types and values); a new exercise gets one empty set.
 */
export async function addPlanExercise(store: Store, weekday: Weekday, exerciseId: string): Promise<PlanExercise> {
  const day = await ensurePlanDay(store, weekday);
  const previous = await previousSets(store, exerciseId);
  let item: PlanExercise | null = null;
  await store.transaction(async () => {
    const position = await nextPosition(store, 'plan_exercise', 'plan_day_id', day.id);
    item = await store.insert<PlanExercise>('plan_exercise', { plan_day_id: day.id, exercise_id: exerciseId, position });
    const sets = previous.length ? previous : [{ set_type: 'normal' as SetType }];
    let p = 1;
    for (const s of sets) {
      await store.insert('plan_set', { plan_exercise_id: item.id, position: p++, ...setValues(s) });
    }
  });
  return item!;
}

/** A new working set with the values of the exercise's last set, which is what people usually plan. */
export async function addPlanSet(store: Store, planExerciseId: string): Promise<PlanSet> {
  const sets = await planSets(store, planExerciseId);
  const last = sets[sets.length - 1];
  const position = await nextPosition(store, 'plan_set', 'plan_exercise_id', planExerciseId);
  return store.insert<PlanSet>('plan_set', {
    plan_exercise_id: planExerciseId,
    position,
    ...setValues(last ?? {}),
    set_type: 'normal',
  });
}

export interface PlanSetPatch {
  weight_kg?: number | null;
  reps?: number | null;
  duration_s?: number | null;
  distance_m?: number | null;
  speed_kmh?: number | null;
  level?: number | null;
  set_type?: SetType;
}

export async function updatePlanSet(store: Store, planSetId: string, patch: PlanSetPatch): Promise<void> {
  const values: Record<string, string | number | null> = {};
  if ('weight_kg' in patch) values.weight_kg = patch.weight_kg ?? null;
  if ('reps' in patch) values.reps = patch.reps ?? null;
  if ('duration_s' in patch) values.duration_s = patch.duration_s ?? null;
  if ('distance_m' in patch) values.distance_m = patch.distance_m ?? null;
  if ('speed_kmh' in patch) values.speed_kmh = patch.speed_kmh ?? null;
  if ('level' in patch) values.level = patch.level ?? null;
  if (patch.set_type) values.set_type = patch.set_type;
  if (Object.keys(values).length) await store.update('plan_set', planSetId, values);
}

export async function removePlanSet(store: Store, planSetId: string): Promise<void> {
  await store.softDelete('plan_set', planSetId);
}

export async function removePlanExercise(store: Store, planExerciseId: string): Promise<void> {
  await store.transaction(async () => {
    for (const s of await planSets(store, planExerciseId)) await store.softDelete('plan_set', s.id);
    await store.softDelete('plan_exercise', planExerciseId);
  });
}

/** Moves an exercise one place up (-1) or down (+1) in its day; positions are renumbered 1..n. */
export async function movePlanExercise(store: Store, planExerciseId: string, step: -1 | 1): Promise<void> {
  const item = await store.get<PlanExercise>('plan_exercise', planExerciseId);
  if (!item) return;
  const items = await planItems(store, item.plan_day_id);
  const i = items.findIndex((x) => x.id === planExerciseId);
  const j = i + step;
  if (i < 0 || j < 0 || j >= items.length) return;
  [items[i], items[j]] = [items[j], items[i]];
  await store.transaction(async () => {
    for (let k = 0; k < items.length; k++) {
      if (items[k].position !== k + 1) await store.update('plan_exercise', items[k].id, { position: k + 1 });
    }
  });
}

// ---------- today ----------

/**
 * Opens today's workout. The one unfinished workout wins if there is one (U1 rule). Otherwise,
 * when today has a plan, a 'ready' workout is created with the planned exercises and target sets
 * copied in. Returns null when there is neither.
 */
export async function openTodaysWorkout(store: Store): Promise<Workout | null> {
  const open = await activeWorkout(store);
  if (open) return open;
  const tree = await loadPlanDay(store, weekdayOf(store.now()));
  if (!tree.day || tree.day.is_rest || !tree.exercises.length) return null;
  const day = tree.day;
  let created: Workout | null = null;
  await store.transaction(async () => {
    created = await store.insert<Workout>('workout', {
      started_at: store.now().toISOString(),
      name: day.name,
      status: 'ready',
      plan_day_id: day.id,
    });
    let position = 1;
    for (const block of tree.exercises) {
      const item = await store.insert<{ id: string } & SyncedRow>('workout_exercise', {
        workout_id: created.id,
        exercise_id: block.item.exercise_id,
        position: position++,
      });
      let p = 1;
      for (const s of block.sets) {
        await store.insert('set', { workout_exercise_id: item.id, position: p++, ...setValues(s), done: 0 });
      }
    }
  });
  return created;
}

/**
 * Writes the workout's name, exercises and sets (types, kg, reps; not the done marks) over the
 * plan of the weekday it came from. Returns that weekday, or null for a workout not from the plan.
 */
export async function saveWorkoutToPlan(store: Store, workoutId: string): Promise<Weekday | null> {
  const workout = await store.get<Workout>('workout', workoutId);
  if (!workout?.plan_day_id) return null;
  const day = await store.get<PlanDay>('plan_day', workout.plan_day_id);
  if (!day) return null;
  const items = await liveItems(store, workoutId);
  await store.transaction(async () => {
    for (const old of await planItems(store, day.id)) {
      for (const s of await planSets(store, old.id)) await store.softDelete('plan_set', s.id);
      await store.softDelete('plan_exercise', old.id);
    }
    await store.update('plan_day', day.id, { name: workout.name, is_rest: 0 });
    let position = 1;
    for (const item of items) {
      const copy = await store.insert<PlanExercise>('plan_exercise', {
        plan_day_id: day.id,
        exercise_id: item.exercise_id,
        position: position++,
      });
      let p = 1;
      for (const s of await liveSets(store, item.id)) {
        await store.insert('plan_set', { plan_exercise_id: copy.id, position: p++, ...setValues(s) });
      }
    }
  });
  return day.weekday as Weekday;
}

/** Weekday name of the plan a workout came from, for "Save changes to Thursday's plan". */
export async function workoutPlanWeekday(store: Store, workout: Workout): Promise<Weekday | null> {
  if (!workout.plan_day_id) return null;
  const day = await store.get<PlanDay>('plan_day', workout.plan_day_id, true);
  return day ? (day.weekday as Weekday) : null;
}

/** True when a workout from today's plan was already finished today; Home then stops offering it. */
export async function planDoneToday(store: Store): Promise<boolean> {
  const now = store.now();
  const day = await getPlanDay(store, weekdayOf(now));
  if (!day) return false;
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const end = new Date(start);
  end.setDate(start.getDate() + 1);
  const row = await store.selectOne<{ n: number }>(
    `SELECT COUNT(*) AS n FROM workout WHERE plan_day_id = ? AND ended_at IS NOT NULL AND ${LIVE}
       AND started_at >= ? AND started_at < ?`,
    [day.id, start.toISOString(), end.toISOString()],
  );
  return (row?.n ?? 0) > 0;
}
