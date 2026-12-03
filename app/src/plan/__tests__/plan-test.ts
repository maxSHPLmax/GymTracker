/**
 * @jest-environment node
 */
import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';

import { openNodeDriver } from '@/store/__testutils__/node-driver';
import { Store } from '@/store/store';
import {
  Workout,
  activeWorkout,
  finishWorkout,
  isEmptyWorkout,
  loadWorkout,
  recentVisits,
  searchExercises,
  startReadyWorkout,
  startWorkout,
  updateSet,
  weekSummary,
  deleteWorkout,
  addExercise,
  removeExercise,
} from '@/workout/workouts';

import {
  addPlanExercise,
  addPlanSet,
  loadPlanDay,
  movePlanExercise,
  openTodaysWorkout,
  planDoneToday,
  removePlanExercise,
  removePlanSet,
  renamePlanDay,
  saveWorkoutToPlan,
  setRestDay,
  todaysPlan,
  updatePlanSet,
  weekPlan,
  weekdayOf,
  workoutPlanWeekday,
} from '../plan';

/** Thursday 3 Dec 2026, 09:00 local time; the test moves the clock. */
async function setup(path = ':memory:') {
  let t = new Date(2026, 11, 3, 9, 0, 0).getTime();
  const store = new Store(openNodeDriver(path), { newId: () => randomUUID(), now: () => new Date(t) });
  await store.open();
  return {
    store,
    advance: (minutes: number) => {
      t += minutes * 60000;
    },
  };
}

async function exerciseId(store: Store, name: string) {
  const e = (await searchExercises(store, name)).find((x) => x.name === name);
  if (!e) throw new Error('missing seed exercise ' + name);
  return e.id;
}

/** Plans a weekday: [exercise, [[kg, reps, type?], ...]]. */
async function plan(store: Store, weekday: 1 | 2 | 3 | 4 | 5 | 6 | 7, name: string, entries: [string, [number | null, number | null, 'warm_up'?][]][]) {
  await renamePlanDay(store, weekday, name);
  for (const [exercise, sets] of entries) {
    const item = await addPlanExercise(store, weekday, await exerciseId(store, exercise));
    for (let i = 1; i < sets.length; i++) await addPlanSet(store, item.id);
    const tree = await loadPlanDay(store, weekday);
    const block = tree.exercises.find((b) => b.item.id === item.id)!;
    for (let i = 0; i < sets.length; i++) {
      const [kg, reps, type] = sets[i];
      await updatePlanSet(store, block.sets[i].id, { weight_kg: kg, reps, set_type: type ?? 'normal' });
    }
  }
}

describe('week plan', () => {
  test('weekday numbers run Monday 1 to Sunday 7', () => {
    expect(weekdayOf(new Date(2026, 11, 3))).toBe(4); // Thursday
    expect(weekdayOf(new Date(2026, 11, 7))).toBe(1); // Monday
    expect(weekdayOf(new Date(2026, 11, 6))).toBe(7); // Sunday
  });

  test('an empty plan is seven rest days and no plan for today', async () => {
    const { store } = await setup();
    const week = await weekPlan(store);
    expect(week).toHaveLength(7);
    expect(week.every((d) => d.isRest && !d.planned)).toBe(true);
    expect(week.filter((d) => d.today).map((d) => d.weekday)).toEqual([4]);
    expect(await todaysPlan(store)).toBeNull();
    expect(await openTodaysWorkout(store)).toBeNull();
  });

  test('plan Monday and Thursday; rows survive a restart and the week repeats', async () => {
    const file = `${os.tmpdir()}/gt-plan-${randomUUID()}.db`;
    const a = await setup(file);
    await plan(a.store, 1, 'Upper body', [['Bench press', [[60, 8], [60, 8], [60, 8]]]]);
    await plan(a.store, 4, 'Legs and back', [
      ['Squat', [[40, 10, 'warm_up'], [80, 8], [80, 8]]],
      ['Pull-up', [[-20, 8], [-20, 8]]],
    ]);

    const b = await setup(file);
    const week = await weekPlan(b.store);
    expect(week.map((d) => (d.planned ? d.name : 'Rest'))).toEqual([
      'Upper body', 'Rest', 'Rest', 'Legs and back', 'Rest', 'Rest', 'Rest',
    ]);
    expect(week[3]).toMatchObject({ exerciseNames: ['Squat', 'Pull-up'], sets: 5, today: true });

    b.advance(7 * 24 * 60); // next Thursday
    expect((await todaysPlan(b.store))?.name).toBe('Legs and back');
    try {
      fs.rmSync(file, { force: true });
    } catch {
      // Windows keeps the file open until the process ends.
    }
  });

  test('every plan row is a synced row', async () => {
    const { store } = await setup();
    await plan(store, 4, 'Legs', [['Squat', [[80, 8]]]]);
    const tree = await loadPlanDay(store, 4);
    for (const row of [tree.day!, tree.exercises[0].item, tree.exercises[0].sets[0]]) {
      expect(row.id).toMatch(/^[0-9a-f-]{36}$/);
      expect(row.created_at).toBeTruthy();
      expect(row.updated_at).toBeTruthy();
      expect(row.deleted_at).toBeNull();
    }
  });

  test('a new plan exercise copies the sets of the last visit; a new set copies the last set', async () => {
    const { store, advance } = await setup();
    const w = await startWorkout(store);
    await addExercise(store, w.id, await exerciseId(store, 'Deadlift'));
    const set = (await loadWorkout(store, w.id))!.exercises[0].sets[0];
    await updateSet(store, set.id, { weight_kg: 120, reps: 5, done: true });
    advance(60);
    await finishWorkout(store, w.id);

    const item = await addPlanExercise(store, 2, await exerciseId(store, 'Deadlift'));
    let tree = await loadPlanDay(store, 2);
    expect(tree.exercises[0].sets.map((s) => [s.weight_kg, s.reps])).toEqual([[120, 5]]);
    await addPlanSet(store, item.id);
    tree = await loadPlanDay(store, 2);
    expect(tree.exercises[0].sets.map((s) => [s.weight_kg, s.reps, s.set_type])).toEqual([
      [120, 5, 'normal'],
      [120, 5, 'normal'],
    ]);

    const fresh = await addPlanExercise(store, 2, await exerciseId(store, 'Hanging leg raise'));
    tree = await loadPlanDay(store, 2);
    expect(tree.exercises.find((b) => b.item.id === fresh.id)!.sets.map((s) => [s.weight_kg, s.reps])).toEqual([[null, null]]);
  });

  test('reorder, remove a set and an exercise', async () => {
    const { store } = await setup();
    await plan(store, 1, 'Upper', [
      ['Bench press', [[60, 8], [60, 8]]],
      ['Pull-up', [[null, 8]]],
      ['Dips', [[null, 10]]],
    ]);
    let tree = await loadPlanDay(store, 1);
    await movePlanExercise(store, tree.exercises[2].item.id, -1);
    await movePlanExercise(store, tree.exercises[0].item.id, -1); // already first: no change
    tree = await loadPlanDay(store, 1);
    expect(tree.exercises.map((b) => b.exercise.name)).toEqual(['Bench press', 'Dips', 'Pull-up']);

    await removePlanSet(store, tree.exercises[0].sets[1].id);
    await removePlanExercise(store, tree.exercises[1].item.id);
    tree = await loadPlanDay(store, 1);
    expect(tree.exercises.map((b) => [b.exercise.name, b.sets.length])).toEqual([
      ['Bench press', 1],
      ['Pull-up', 1],
    ]);
  });

  test('a rest day keeps its exercises and has no plan for today', async () => {
    const { store } = await setup();
    await plan(store, 4, 'Legs', [['Squat', [[80, 8]]]]);
    await setRestDay(store, 4, true);
    expect(await todaysPlan(store)).toBeNull();
    expect(await openTodaysWorkout(store)).toBeNull();
    await setRestDay(store, 4, false);
    expect((await todaysPlan(store))?.exerciseNames).toEqual(['Squat']);
  });
});

describe("today's workout from the plan", () => {
  async function planned() {
    const ctx = await setup();
    await plan(ctx.store, 4, 'Legs and back', [
      ['Squat', [[40, 10, 'warm_up'], [80, 8], [80, 8]]],
      ['Pull-up', [[-20, 8]]],
      ['Hanging leg raise', [[null, 45]]],
    ]);
    return ctx;
  }

  test('opening copies the plan into a ready workout without starting the clock', async () => {
    const { store } = await planned();
    const w = (await openTodaysWorkout(store))!;
    expect(w).toMatchObject({ status: 'ready', name: 'Legs and back', ended_at: null });
    expect(await workoutPlanWeekday(store, w)).toBe(4);
    const tree = (await loadWorkout(store, w.id))!;
    expect(tree.exercises.map((b) => b.exercise.name)).toEqual(['Squat', 'Pull-up', 'Hanging leg raise']);
    expect(tree.exercises[0].sets.map((s) => [s.set_type, s.weight_kg, s.reps, s.done])).toEqual([
      ['warm_up', 40, 10, 0],
      ['normal', 80, 8, 0],
      ['normal', 80, 8, 0],
    ]);
    expect(isEmptyWorkout(tree)).toBe(true);
    // Opening again returns the same workout; it is the one unfinished workout.
    expect((await openTodaysWorkout(store))!.id).toBe(w.id);
    expect((await startWorkout(store)).id).toBe(w.id);
    expect((await activeWorkout(store))!.id).toBe(w.id);
  });

  test('edits change today only until saved to the plan', async () => {
    const { store } = await planned();
    const w = (await openTodaysWorkout(store))!;
    let tree = (await loadWorkout(store, w.id))!;
    await updateSet(store, tree.exercises[0].sets[1].id, { weight_kg: 85 });
    await removeExercise(store, tree.exercises[2].item.id);
    await addExercise(store, w.id, await exerciseId(store, 'Leg press'));

    let planTree = await loadPlanDay(store, 4);
    expect(planTree.exercises.map((b) => b.exercise.name)).toEqual(['Squat', 'Pull-up', 'Hanging leg raise']);
    expect(planTree.exercises[0].sets[1].weight_kg).toBe(80);

    expect(await saveWorkoutToPlan(store, w.id)).toBe(4);
    planTree = await loadPlanDay(store, 4);
    expect(planTree.exercises.map((b) => b.exercise.name)).toEqual(['Squat', 'Pull-up', 'Leg press']);
    expect(planTree.exercises[0].sets.map((s) => [s.set_type, s.weight_kg, s.reps])).toEqual([
      ['warm_up', 40, 10],
      ['normal', 85, 8],
      ['normal', 80, 8],
    ]);
    // The workout itself is unchanged by saving.
    tree = (await loadWorkout(store, w.id))!;
    expect(tree.workout.status).toBe('ready');
  });

  test('Start runs the clock; Finish keeps done sets only; the visit counts from Start', async () => {
    const { store, advance } = await planned();
    const w = (await openTodaysWorkout(store))!;
    advance(30); // opened at home, started at the gym
    await startReadyWorkout(store, w.id);
    const started = (await activeWorkout(store)) as Workout;
    expect(started.status).toBe('started');
    expect(started.started_at).toBe(new Date(2026, 11, 3, 9, 30).toISOString());

    const tree = (await loadWorkout(store, w.id))!;
    await updateSet(store, tree.exercises[0].sets[1].id, { done: true });
    await updateSet(store, tree.exercises[1].sets[0].id, { done: true }); // -20 kg × 8
    advance(50);
    await finishWorkout(store, w.id);

    expect(await planDoneToday(store)).toBe(true);
    const [visit] = await recentVisits(store);
    expect(visit).toMatchObject({ durationMs: 50 * 60000, sets: 2, volumeKg: 640 });
    expect(visit.exerciseNames).toEqual(['Squat', 'Pull-up']);
    expect((await weekSummary(store)).visits).toBe(1);

    // Editing the plan later does not change the finished visit.
    const planTree = await loadPlanDay(store, 4);
    await updatePlanSet(store, planTree.exercises[0].sets[1].id, { weight_kg: 100 });
    const after = (await loadWorkout(store, w.id))!;
    expect(after.exercises[0].sets.map((s) => s.weight_kg)).toEqual([80]);
  });

  test('discard removes the ready workout and the plan is offered again', async () => {
    const { store } = await planned();
    const w = (await openTodaysWorkout(store))!;
    expect(await planDoneToday(store)).toBe(false);
    await deleteWorkout(store, w.id);
    expect(await activeWorkout(store)).toBeNull();
    expect((await weekSummary(store)).visits).toBe(0);
    const again = (await openTodaysWorkout(store))!;
    expect(again.id).not.toBe(w.id);
  });

  test('a ready workout stays after midnight', async () => {
    const { store, advance } = await planned();
    const w = (await openTodaysWorkout(store))!;
    advance(24 * 60); // Friday: rest day
    expect(await todaysPlan(store)).toBeNull();
    expect((await openTodaysWorkout(store))!.id).toBe(w.id);
  });

  test('a workout not from the plan cannot be saved to it', async () => {
    const { store } = await planned();
    const w = await startWorkout(store);
    expect(w.status).toBe('started');
    expect(await saveWorkoutToPlan(store, w.id)).toBeNull();
  });
});
