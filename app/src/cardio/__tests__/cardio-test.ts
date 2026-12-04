/**
 * @jest-environment node
 */
import { randomUUID } from 'node:crypto';

import { exerciseHistory, newBestMap } from '@/history/history';
import { cardioSessionText } from '@/history/exercise-progress-view';
import { headline } from '@/history/progress-view';
import { exerciseMode, sessionStats } from '@/history/stats';
import { createOwnExercise, equipmentOptions, exerciseMeta, listExercises } from '@/library/library';
import { addPlanExercise, loadPlanDay, openTodaysWorkout, weekdayOf } from '@/plan/plan';
import { loadRestState } from '@/rest/rest';
import { beginRest } from '@/rest/service';
import { openNodeDriver } from '@/store/__testutils__/node-driver';
import { MIGRATIONS, migrate } from '@/store/migrations';
import { Store } from '@/store/store';
import {
  addExercise,
  addSet,
  finishWorkout,
  loadWorkout,
  searchExercises,
  startWorkout,
  summarize,
  updateSet,
} from '@/workout/workouts';

import {
  derived,
  effective,
  formatCardioSet,
  formatCardioTime,
  formatPace,
  levelKind,
  paceFromSpeed,
  parseCardioTime,
  parseKm,
  parseLevel,
  parseSpeed,
} from '../cardio';

const CARDIO = [
  'Elliptical',
  'Exercise bike',
  'Jump rope',
  'Rowing machine',
  'Running (outdoors)',
  'Running (treadmill)',
  'Stair stepper',
  'Swimming',
  'Walking (incline)',
];

async function newStore(at = new Date(2026, 11, 4, 9, 0, 0)) {
  let t = at.getTime();
  const store = new Store(openNodeDriver(), { newId: () => randomUUID(), now: () => new Date(t++) });
  await store.open();
  return store;
}

async function exercise(store: Store, name: string) {
  return (await searchExercises(store, name)).find((e) => e.name === name)!;
}

/** Logs one set for the exercise in a new workout and finishes it. */
async function logCardio(store: Store, name: string, values: Parameters<typeof updateSet>[2]) {
  const w = await startWorkout(store);
  await addExercise(store, w.id, (await exercise(store, name)).id);
  const tree = (await loadWorkout(store, w.id))!;
  const set = tree.exercises.at(-1)!.sets[0];
  await updateSet(store, set.id, { ...values, done: true });
  await finishWorkout(store, w.id);
  return { workoutId: w.id, setId: set.id };
}

describe('cardio calculations', () => {
  test('the third of time, distance and speed is calculated from the other two', () => {
    expect(derived({ duration_s: 1800, distance_m: 5200, speed_kmh: null })).toEqual({ field: 'speed_kmh', value: 10.4 });
    expect(derived({ duration_s: 1200, distance_m: null, speed_kmh: 10 })!.field).toBe('distance_m');
    expect(derived({ duration_s: 1200, distance_m: null, speed_kmh: 10 })!.value).toBeCloseTo(3333.33, 1);
    expect(derived({ duration_s: null, distance_m: 5000, speed_kmh: 10 })).toEqual({ field: 'duration_s', value: 1800 });
    expect(derived({ duration_s: 900, distance_m: null, speed_kmh: null })).toBeNull();
    expect(derived({ duration_s: 1800, distance_m: 5200, speed_kmh: 11 })).toBeNull();
    expect(effective({ duration_s: 1800, distance_m: 5200, speed_kmh: null }).speed_kmh).toBeCloseTo(10.4);
  });

  test('pace: 10.4 km/h is 5:46 per km; no speed, no pace', () => {
    expect(formatPace(paceFromSpeed(10.4)!)).toBe('5:46');
    expect(paceFromSpeed(null)).toBeNull();
  });

  test('parsing: time as mm:ss, h:mm:ss or whole minutes; km with a comma; incline may be negative', () => {
    expect(parseCardioTime('30:00')).toBe(1800);
    expect(parseCardioTime('1:05:00')).toBe(3900);
    expect(parseCardioTime('30')).toBe(1800);
    expect(parseCardioTime('')).toBeNull();
    expect(parseCardioTime('30:')).toBeUndefined();
    expect(parseCardioTime('1:75')).toBeUndefined();
    expect(parseKm('5,2')).toBe(5200);
    expect(parseKm('5.')).toBeUndefined();
    expect(parseSpeed('10.4')).toBe(10.4);
    expect(parseLevel('-2%')).toBe(-2);
    expect(parseLevel('8')).toBe(8);
    expect(formatCardioTime(3900)).toBe('1:05:00');
  });

  test('level or incline by equipment; text of a set as typed', () => {
    expect(levelKind('treadmill')).toBe('incline');
    expect(levelKind('stair_stepper')).toBe('level');
    expect(levelKind('rowing_machine')).toBeNull();
    expect(formatCardioSet({ duration_s: 1800, distance_m: 5200, speed_kmh: null, level: 8 }, 'elliptical')).toBe('30:00 · 5.2 km · level 8');
    expect(formatCardioSet({ duration_s: 900, distance_m: null, speed_kmh: null, level: 2 }, 'treadmill')).toBe('15:00 · incline 2%');
    expect(formatCardioSet({ duration_s: null, distance_m: null, speed_kmh: null }, null)).toBe('—');
  });
});

describe('cardio in the library, workout, history and plan', () => {
  test('Cardio is a group with the nine built-in cardio exercises; the form offers cardio equipment', async () => {
    const store = await newStore();
    const list = await listExercises(store, { group: 'Cardio' });
    expect(list.map((e) => e.name)).toEqual(CARDIO);
    expect(list.every((e) => e.kind === 'cardio' && !e.is_custom)).toBe(true);
    expect(exerciseMeta(list.find((e) => e.name === 'Stair stepper')!)).toBe('Cardio · stair stepper');
    expect(equipmentOptions('cardio')).toContain('treadmill');
    expect(equipmentOptions('weight_reps')).not.toContain('treadmill');
    const own = await createOwnExercise(store, { name: 'Cross trainer', muscle_group: 'Cardio', equipment: 'elliptical', kind: 'cardio' });
    expect(own.kind).toBe('cardio');
  });

  test('Running 30:00 and 5.2 km: saved, shown in History, best distance 5.2 km and 10.4 km/h (pace 5:46)', async () => {
    const store = await newStore();
    const { workoutId } = await logCardio(store, 'Running (treadmill)', { duration_s: 1800, distance_m: 5200, level: 1 });
    const tree = (await loadWorkout(store, workoutId))!;
    const set = tree.exercises[0].sets[0];
    expect(set).toMatchObject({ duration_s: 1800, distance_m: 5200, speed_kmh: null, level: 1 });
    expect(formatCardioSet(set, 'treadmill')).toBe('30:00 · 5.2 km · incline 1%');

    const h = (await exerciseHistory(store, (await exercise(store, 'Running (treadmill)')).id))!;
    expect(h.summary.mode).toBe('cardio');
    expect(h.summary.bestDistance).toBe(5200);
    expect(h.summary.bestSpeed).toBeCloseTo(10.4);
    expect(h.summary.longestTime).toBe(1800);
    expect(headline(h.summary)).toEqual({ value: '5.2', caption: 'Best km' });
    expect(cardioSessionText(sessionStats(h.sessions[0].sets, 'cardio'))).toBe('30:00 · 5.2 km · 10.4 km/h · pace 5:46');
  });

  test('Stair stepper 15:00 at level 8 without distance: no pace, nothing breaks', async () => {
    const store = await newStore();
    await logCardio(store, 'Stair stepper', { duration_s: 900, level: 8 });
    const h = (await exerciseHistory(store, (await exercise(store, 'Stair stepper')).id))!;
    expect(h.summary).toMatchObject({ mode: 'cardio', bestDistance: null, bestSpeed: null, longestTime: 900 });
    expect(cardioSessionText(sessionStats(h.sessions[0].sets, 'cardio'))).toBe('15:00');
    expect(headline(h.summary)).toEqual({ value: '15:00', caption: 'Longest' });
  });

  test('several intervals add up per session; a set with only time and speed gets its distance', async () => {
    const store = await newStore();
    const w = await startWorkout(store);
    await addExercise(store, w.id, (await exercise(store, 'Running (outdoors)')).id);
    const item = (await loadWorkout(store, w.id))!.exercises[0].item;
    const first = (await loadWorkout(store, w.id))!.exercises[0].sets[0];
    await updateSet(store, first.id, { duration_s: 600, distance_m: 1400, done: true });
    const second = await addSet(store, item.id);
    await updateSet(store, second.id, { duration_s: 1200, speed_kmh: 10, done: true });
    await finishWorkout(store, w.id);
    const h = (await exerciseHistory(store, (await exercise(store, 'Running (outdoors)')).id))!;
    const st = sessionStats(h.sessions[0].sets, 'cardio');
    expect(st.totalTime).toBe(1800);
    expect(st.distance).toBeCloseTo(1400 + 3333.33, 0);
    expect(st.bestSpeed).toBe(10);
  });

  test('cardio never changes volume, 1RM or New best', async () => {
    const store = await newStore();
    const w = await startWorkout(store);
    await addExercise(store, w.id, (await exercise(store, 'Exercise bike')).id);
    const set = (await loadWorkout(store, w.id))!.exercises[0].sets[0];
    await updateSet(store, set.id, { duration_s: 1200, level: 6, done: true });
    await finishWorkout(store, w.id);
    await logCardio(store, 'Exercise bike', { duration_s: 2400, level: 9 });
    const summary = await summarize(store, (await store.get('workout', w.id))!);
    expect(summary.volumeKg).toBe(0);
    expect((await newBestMap(store)).size).toBe(0);
    const h = (await exerciseHistory(store, (await exercise(store, 'Exercise bike')).id))!;
    expect(h.summary.oneRm).toBeNull();
    expect(exerciseMode(h.sessions, 'cardio')).toBe('cardio');
  });

  test('no rest timer after a cardio set', async () => {
    const store = await newStore();
    const w = await startWorkout(store);
    await addExercise(store, w.id, (await exercise(store, 'Rowing machine')).id);
    const set = (await loadWorkout(store, w.id))!.exercises[0].sets[0];
    await updateSet(store, set.id, { duration_s: 600, done: true });
    expect(await beginRest(store, w.id, set.id)).toBeNull();
    expect(await loadRestState(store)).toBeNull();
  });

  test('a cardio set with only a time is kept at Finish', async () => {
    const store = await newStore();
    const w = await startWorkout(store);
    await addExercise(store, w.id, (await exercise(store, 'Jump rope')).id);
    const set = (await loadWorkout(store, w.id))!.exercises[0].sets[0];
    await updateSet(store, set.id, { duration_s: 300 });
    await finishWorkout(store, w.id);
    expect((await loadWorkout(store, w.id))!.exercises[0].sets).toHaveLength(1);
  });

  test('plan: targets are copied from the last session and into today\'s workout', async () => {
    const store = await newStore();
    await logCardio(store, 'Running (treadmill)', { duration_s: 1800, distance_m: 5200, speed_kmh: 10.5, level: 1 });
    const weekday = weekdayOf(store.now());
    await addPlanExercise(store, weekday, (await exercise(store, 'Running (treadmill)')).id);
    const planned = (await loadPlanDay(store, weekday)).exercises[0].sets[0];
    expect(planned).toMatchObject({ duration_s: 1800, distance_m: 5200, speed_kmh: 10.5, level: 1 });
    const today = (await openTodaysWorkout(store))!;
    const set = (await loadWorkout(store, today.id))!.exercises[0].sets[0];
    expect(set).toMatchObject({ duration_s: 1800, distance_m: 5200, speed_kmh: 10.5, level: 1, done: 0 });
  });
});

describe('migration 7 on the previous version', () => {
  test('keeps exercises, links and data; adds cardio; skips a built-in whose name an own exercise has', async () => {
    const db = openNodeDriver();
    await migrate(db, MIGRATIONS, 6);
    const store = new Store(db, { newId: () => randomUUID(), now: () => new Date(2026, 11, 4) });
    const own = await store.insert('exercise', { name: 'Swimming', is_custom: 1, kind: 'time', rest_s: 60 });
    const w = await store.insert('workout', { started_at: '2026-12-03T10:00:00.000Z' });
    const item = await store.insert('workout_exercise', { workout_id: w.id, exercise_id: own.id, position: 1 });
    await store.insert('set', { workout_exercise_id: item.id, position: 1, duration_s: 900, done: 1 });

    expect(await migrate(db)).toBe(7);
    const kept = await db.first<{ name: string; kind: string; rest_s: number }>('SELECT name, kind, rest_s FROM exercise WHERE id = ?', [own.id]);
    expect(kept).toEqual({ name: 'Swimming', kind: 'time', rest_s: 60 });
    const swims = await db.all<{ id: string }>("SELECT id FROM exercise WHERE lower(name) = 'swimming'");
    expect(swims).toHaveLength(1);
    expect(await db.first<{ n: number }>("SELECT COUNT(*) AS n FROM exercise WHERE kind = 'cardio'")).toEqual({ n: 8 });
    // Links still hold and foreign keys are on again.
    expect(await db.all('PRAGMA foreign_key_check')).toEqual([]);
    expect(await db.first<{ foreign_keys: number }>('PRAGMA foreign_keys')).toEqual({ foreign_keys: 1 });
    await expect(
      store.insert('workout_exercise', { workout_id: w.id, exercise_id: 'no-such-exercise', position: 2 }),
    ).rejects.toThrow();
    // The kind check is still there, now with cardio.
    await expect(store.insert('exercise', { name: 'Bad kind', kind: 'dance' })).rejects.toThrow();
    const set = await db.first<{ distance_m: null; speed_kmh: null; level: null }>('SELECT distance_m, speed_kmh, level FROM "set"');
    expect(set).toEqual({ distance_m: null, speed_kmh: null, level: null });
  });
});
