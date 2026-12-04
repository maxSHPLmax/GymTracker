/**
 * @jest-environment node
 */
import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

import { openNodeDriver } from '@/store/__testutils__/node-driver';
import { LATEST_VERSION } from '@/store/migrations';
import { Store } from '@/store/store';

import { formatPrevious } from '../format';
import {
  Exercise,
  WorkoutSet,
  activeWorkout,
  addExercise,
  addSet,
  createExercise,
  deleteWorkout,
  finishWorkout,
  isEmptyWorkout,
  loadWorkout,
  recentVisits,
  removeExercise,
  removeSet,
  renameWorkout,
  repeatLastWorkout,
  searchExercises,
  setVolume,
  startWorkout,
  updateSet,
  weekStart,
  weekSummary,
} from '../workouts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** A store with a clock the test moves forward. Starts Wed 2 Dec 2026, 18:00 local time. */
async function setup() {
  let t = new Date(2026, 11, 2, 18, 0, 0).getTime();
  const store = new Store(openNodeDriver(), { newId: () => randomUUID(), now: () => new Date(t) });
  await store.open();
  return {
    store,
    advance: (minutes: number) => {
      t += minutes * 60000;
    },
    setNow: (d: Date) => {
      t = d.getTime();
    },
  };
}

async function exercise(store: Store, name: string): Promise<Exercise> {
  const e = (await searchExercises(store, name)).find((x) => x.name === name);
  if (!e) throw new Error('missing seed exercise ' + name);
  return e;
}

/** Logs a finished visit: each entry is [exercise name, [[kg, reps, type?], ...]]. */
async function logVisit(
  ctx: Awaited<ReturnType<typeof setup>>,
  entries: [string, [number | null, number, 'warm_up'?][]][],
  minutes = 60,
) {
  const w = await startWorkout(ctx.store);
  for (const [name, sets] of entries) {
    const item = await addExercise(ctx.store, w.id, (await exercise(ctx.store, name)).id);
    const tree = await loadWorkout(ctx.store, w.id);
    const existing = tree!.exercises.find((b) => b.item.id === item.id)!.sets;
    for (let i = 0; i < sets.length; i++) {
      const [kg, reps, type] = sets[i];
      const id = existing[i]?.id ?? (await addSet(ctx.store, item.id)).id;
      await updateSet(ctx.store, id, { weight_kg: kg, reps, done: true, set_type: type ?? 'normal' });
    }
  }
  ctx.advance(minutes);
  await finishWorkout(ctx.store, w.id);
  ctx.advance(60 * 24);
  return w;
}

describe('schema for U1', () => {
  test('migrations 2 and 3: set_type, workout name, 30 built-in exercises', async () => {
    const { store } = await setup();
    expect(LATEST_VERSION).toBeGreaterThanOrEqual(3);
    const all = (await searchExercises(store, '')).filter((e) => e.name !== 'Plank' && e.kind !== 'cardio'); // Plank: migration 6 (U3); cardio: migration 7 (U9)
    expect(all).toHaveLength(30);
    expect(all.every((e) => e.is_custom === 0 && UUID.test(e.id))).toBe(true);
    expect(new Set(all.map((e) => e.name)).size).toBe(30);
  });

  test('search ignores case and treats % and _ as text', async () => {
    const { store } = await setup();
    expect((await searchExercises(store, 'BENCH')).map((e) => e.name)).toEqual([
      'Bench press',
      'Dumbbell bench press',
      'Incline bench press',
    ]);
    expect(await searchExercises(store, '%')).toEqual([]);
  });
});

describe('start and resume', () => {
  test('one unfinished workout at a time', async () => {
    const { store } = await setup();
    const a = await startWorkout(store);
    const b = await startWorkout(store);
    expect(b.id).toBe(a.id);
    expect((await activeWorkout(store))?.id).toBe(a.id);
    expect(a.ended_at).toBeNull();
  });

  test('entries survive reopening the database (resume after restart)', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gt-u1-'));
    const file = path.join(dir, 'u1.db');
    const clock = () => new Date(2026, 11, 2, 18, 0, 0);
    try {
      const d1 = openNodeDriver(file);
      const s1 = new Store(d1, { newId: () => randomUUID(), now: clock });
      await s1.open();
      const w = await startWorkout(s1);
      const item = await addExercise(s1, w.id, (await exercise(s1, 'Pull-up')).id);
      const set = (await loadWorkout(s1, w.id))!.exercises[0].sets[0];
      await updateSet(s1, set.id, { weight_kg: -20, reps: 8, done: true });
      d1.close();

      const d2 = openNodeDriver(file);
      const s2 = new Store(d2, { newId: () => randomUUID(), now: clock });
      await s2.open();
      const again = await activeWorkout(s2);
      expect(again?.id).toBe(w.id);
      expect(again?.started_at).toBe(w.started_at);
      const tree = await loadWorkout(s2, w.id);
      expect(tree!.exercises[0].item.id).toBe(item.id);
      expect(tree!.exercises[0].sets[0]).toMatchObject({ weight_kg: -20, reps: 8, done: 1 });
      d2.close();
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('exercises and sets', () => {
  test('a new exercise gets one empty set; add, change, remove sets', async () => {
    const { store } = await setup();
    const w = await startWorkout(store);
    const item = await addExercise(store, w.id, (await exercise(store, 'Squat')).id);
    let tree = await loadWorkout(store, w.id);
    expect(tree!.exercises[0].sets).toHaveLength(1);
    expect(tree!.exercises[0].sets[0]).toMatchObject({ position: 1, set_type: 'normal', done: 0, weight_kg: null });

    const second = await addSet(store, item.id);
    expect(second.position).toBe(2);
    await updateSet(store, second.id, { weight_kg: 100, reps: 5 });
    await updateSet(store, tree!.exercises[0].sets[0].id, { set_type: 'warm_up' });
    await removeSet(store, second.id);
    tree = await loadWorkout(store, w.id);
    expect(tree!.exercises[0].sets.map((s) => s.set_type)).toEqual(['warm_up']);
    expect((await store.get<WorkoutSet>('set', second.id, true))?.deleted_at).not.toBeNull();
  });

  test('exercises keep their order; removing one removes its sets', async () => {
    const { store } = await setup();
    const w = await startWorkout(store);
    const a = await addExercise(store, w.id, (await exercise(store, 'Bench press')).id);
    await addExercise(store, w.id, (await exercise(store, 'Pull-up')).id);
    let tree = await loadWorkout(store, w.id);
    expect(tree!.exercises.map((b) => b.exercise.name)).toEqual(['Bench press', 'Pull-up']);
    const setId = tree!.exercises[0].sets[0].id;
    await removeExercise(store, a.id);
    tree = await loadWorkout(store, w.id);
    expect(tree!.exercises.map((b) => b.exercise.name)).toEqual(['Pull-up']);
    expect((await store.get('set', setId, true))?.deleted_at).not.toBeNull();
  });

  test('create a custom exercise by name', async () => {
    const { store } = await setup();
    const e = await createExercise(store, '  Cable crunch ');
    expect(e).toMatchObject({ name: 'Cable crunch', is_custom: 1 });
    expect((await searchExercises(store, 'crunch')).map((x) => x.id)).toEqual([e.id]);
    await expect(createExercise(store, '   ')).rejects.toThrow();
  });

  test('rename; an empty name falls back to the default', async () => {
    const { store } = await setup();
    const w = await startWorkout(store);
    await renameWorkout(store, w.id, 'Upper body');
    expect((await loadWorkout(store, w.id))!.workout.name).toBe('Upper body');
    await renameWorkout(store, w.id, '  ');
    expect((await loadWorkout(store, w.id))!.workout.name).toBeNull();
  });
});

describe('previous values', () => {
  test('come from the last finished visit with that exercise, matched by set type', async () => {
    const ctx = await setup();
    await logVisit(ctx, [['Bench press', [[60, 10], [65, 8]]]]);
    await logVisit(ctx, [
      ['Bench press', [[40, 12, 'warm_up'], [70, 8], [70, 7]]],
      ['Squat', [[100, 5]]],
    ]);
    await logVisit(ctx, [['Squat', [[105, 5]]]]); // newer, but without bench press

    const w = await startWorkout(ctx.store);
    await addExercise(ctx.store, w.id, (await exercise(ctx.store, 'Bench press')).id);
    const sets = (await loadWorkout(ctx.store, w.id))!.exercises[0].sets;
    // Same number and types of sets as last time.
    expect(sets.map((s) => s.set_type)).toEqual(['warm_up', 'normal', 'normal']);
    expect(sets.map((s) => formatPrevious(s.previous))).toEqual(['40 × 12', '70 × 8', '70 × 7']);
  });

  test('ignore deleted rows and the current visit', async () => {
    const ctx = await setup();
    await logVisit(ctx, [['Deadlift', [[140, 5]]]]);
    const deleted = await logVisit(ctx, [['Deadlift', [[150, 3]]]]);
    await deleteWorkout(ctx.store, deleted.id);

    const w = await startWorkout(ctx.store);
    const item = await addExercise(ctx.store, w.id, (await exercise(ctx.store, 'Deadlift')).id);
    const first = (await loadWorkout(ctx.store, w.id))!.exercises[0].sets[0];
    await updateSet(ctx.store, first.id, { weight_kg: 200, reps: 1, done: true });
    await addSet(ctx.store, item.id);
    const sets = (await loadWorkout(ctx.store, w.id))!.exercises[0].sets;
    expect(sets.map((s) => formatPrevious(s.previous))).toEqual(['140 × 5', '—']);
  });

  test('body weight and counterweight are shown as BW and with the minus', async () => {
    const ctx = await setup();
    await logVisit(ctx, [['Pull-up', [[null, 9], [-20, 8]]]]);
    const w = await startWorkout(ctx.store);
    await addExercise(ctx.store, w.id, (await exercise(ctx.store, 'Pull-up')).id);
    const sets = (await loadWorkout(ctx.store, w.id))!.exercises[0].sets;
    expect(sets.map((s) => formatPrevious(s.previous))).toEqual(['BW × 9', '-20 × 8']);
  });
});

describe('finish', () => {
  test('removes untouched sets and empty exercises, keeps done and filled ones', async () => {
    const ctx = await setup();
    const w = await startWorkout(ctx.store);
    const bench = await addExercise(ctx.store, w.id, (await exercise(ctx.store, 'Bench press')).id);
    await addExercise(ctx.store, w.id, (await exercise(ctx.store, 'Lat pulldown')).id);
    const tree = await loadWorkout(ctx.store, w.id);
    await updateSet(ctx.store, tree!.exercises[0].sets[0].id, { weight_kg: 70, reps: 8, done: true });
    const filled = await addSet(ctx.store, bench.id);
    await updateSet(ctx.store, filled.id, { weight_kg: 70, reps: 6 }); // values, not done: kept
    await addSet(ctx.store, bench.id); // untouched: removed
    ctx.advance(45);
    await finishWorkout(ctx.store, w.id);

    const after = await loadWorkout(ctx.store, w.id);
    expect(after!.workout.ended_at).not.toBeNull();
    expect(after!.exercises.map((b) => b.exercise.name)).toEqual(['Bench press']);
    expect(after!.exercises[0].sets).toHaveLength(2);
    expect(await activeWorkout(ctx.store)).toBeNull();
  });

  test('an empty workout is recognised and can be discarded', async () => {
    const { store } = await setup();
    const w = await startWorkout(store);
    await addExercise(store, w.id, (await exercise(store, 'Squat')).id);
    expect(isEmptyWorkout((await loadWorkout(store, w.id))!)).toBe(true);
    await deleteWorkout(store, w.id);
    expect(await activeWorkout(store)).toBeNull();
    expect(await loadWorkout(store, w.id)).toBeNull();
  });
});

describe('Home numbers', () => {
  test('duration, set count and volume of a finished visit', async () => {
    const ctx = await setup();
    const w = await logVisit(
      ctx,
      [
        ['Bench press', [[40, 12, 'warm_up'], [70, 8], [72.5, 7]]],
        ['Pull-up', [[null, 9], [-20, 8]]],
      ],
      62,
    );
    await renameWorkout(ctx.store, w.id, 'Upper body');
    const [v] = await recentVisits(ctx.store);
    expect(v).toMatchObject({
      name: 'Upper body',
      exerciseNames: ['Bench press', 'Pull-up'],
      sets: 4, // warm-up not counted
      volumeKg: 70 * 8 + 72.5 * 7, // warm-up, body weight and counterweight add 0
      durationMs: 62 * 60000,
    });
  });

  test('volume rules (D22)', () => {
    const base = { done: 1, set_type: 'normal' as const };
    expect(setVolume({ ...base, weight_kg: 50, reps: 10 })).toBe(500);
    expect(setVolume({ ...base, weight_kg: -20, reps: 8 })).toBe(0);
    expect(setVolume({ ...base, weight_kg: null, reps: 8 })).toBe(0);
    expect(setVolume({ ...base, set_type: 'warm_up', weight_kg: 50, reps: 10 })).toBe(0);
    expect(setVolume({ ...base, done: 0, weight_kg: 50, reps: 10 })).toBe(0);
  });

  test('recent visits: newest first, without deleted or unfinished ones', async () => {
    const ctx = await setup();
    const a = await logVisit(ctx, [['Squat', [[100, 5]]]]);
    const b = await logVisit(ctx, [['Deadlift', [[140, 5]]]]);
    const c = await logVisit(ctx, [['Bench press', [[70, 8]]]]);
    await deleteWorkout(ctx.store, b.id);
    await startWorkout(ctx.store);
    expect((await recentVisits(ctx.store)).map((v) => v.id)).toEqual([c.id, a.id]);
  });

  test('week summary from Monday, with day marks', async () => {
    const ctx = await setup();
    ctx.setNow(new Date(2026, 10, 30, 18, 0)); // Mon 30 Nov
    await logVisit(ctx, [['Squat', [[100, 5], [100, 5]]]], 60); // ends Tue 1 Dec 18:00 after advancing a day
    ctx.setNow(new Date(2026, 10, 28, 10, 0)); // Sat 28 Nov, previous week
    await logVisit(ctx, [['Squat', [[90, 5]]]], 30);
    ctx.setNow(new Date(2026, 11, 2, 9, 0)); // Wed 2 Dec
    const week = await weekSummary(ctx.store);
    expect(week).toMatchObject({ visits: 1, goal: 3, sets: 2, timeMs: 60 * 60000 });
    expect(week.days.map((d) => (d.visited ? 'x' : d.today ? 'o' : '.')).join('')).toBe('x.o....');
    expect(weekStart(new Date(2026, 11, 6, 23, 0))).toEqual(new Date(2026, 10, 30));
  });
});

describe('repeat last', () => {
  test('same exercises in the same order, empty sets, previous values shown', async () => {
    const ctx = await setup();
    const last = await logVisit(ctx, [
      ['Bench press', [[40, 12, 'warm_up'], [70, 8]]],
      ['Pull-up', [[null, 9], [null, 8], [null, 7]]],
    ]);
    await renameWorkout(ctx.store, last.id, 'Upper body');
    const w = await repeatLastWorkout(ctx.store);
    const tree = (await loadWorkout(ctx.store, w!.id))!;
    expect(tree.workout).toMatchObject({ name: 'Upper body', source_workout_id: last.id, ended_at: null });
    expect(tree.exercises.map((b) => b.exercise.name)).toEqual(['Bench press', 'Pull-up']);
    expect(tree.exercises.map((b) => b.sets.length)).toEqual([2, 3]);
    const sets = tree.exercises.flatMap((b) => b.sets);
    expect(sets.every((s) => s.weight_kg === null && s.reps === null && !s.done)).toBe(true);
    expect(sets.map((s) => formatPrevious(s.previous))).toEqual(['40 × 12', '70 × 8', 'BW × 9', 'BW × 8', 'BW × 7']);
    // A second call gives the unfinished one, not a new visit.
    expect((await repeatLastWorkout(ctx.store))!.id).toBe(w!.id);
  });

  test('nothing to repeat without a finished visit', async () => {
    const { store } = await setup();
    expect(await repeatLastWorkout(store)).toBeNull();
  });
});
