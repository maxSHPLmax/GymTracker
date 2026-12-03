/**
 * @jest-environment node
 */
import { deleteWorkout, loadWorkout, repeatWorkout, startWorkout } from '@/workout/workouts';

import { setup } from '../__testutils__/fixtures';
import { exerciseHistory, monthHistory, newBestMap, trainedExercises } from '../history';
import { formatOneRm } from '../stats';

const at = (month: number, day: number, hour = 18) => new Date(2026, month, day, hour, 0, 0);

describe('visits of a month', () => {
  test('only finished, not deleted visits; days and New best match', async () => {
    const { store, logVisit, setNow } = await setup();
    await logVisit(at(9, 30), 'Upper', { 'Bench press': [[70, 8]] });
    const nov2 = await logVisit(at(10, 2), 'Upper', { 'Bench press': [[70, 8]] });
    const nov9 = await logVisit(at(10, 9), 'Upper', { 'Bench press': [[40, 10, 'W'], [72.5, 8], [72.5, 7]] });
    const gone = await logVisit(at(10, 11), 'Legs', { Squat: [[100, 8]] });
    await deleteWorkout(store, gone);
    setNow(at(10, 28));
    await startWorkout(store); // unfinished: not in history

    const nov = await monthHistory(store, 2026, 10);
    expect(nov.visits.map((v) => v.id)).toEqual([nov9, nov2]);
    expect([...nov.days.keys()].sort((a, b) => a - b)).toEqual([2, 9]);
    expect(nov.visits[0]).toMatchObject({ name: 'Upper', sets: 2, newBest: true });
    expect(nov.visits[1].newBest).toBe(false);
    expect((await monthHistory(store, 2026, 9)).visits).toHaveLength(1);
    expect((await monthHistory(store, 2026, 11)).visits).toHaveLength(0);
  });

  test('a visit starting just before midnight belongs to its own day', async () => {
    const { store, logVisit } = await setup();
    await logVisit(new Date(2026, 10, 30, 23, 30), 'Late', { Squat: [[100, 5]] }, 60);
    const nov = await monthHistory(store, 2026, 10);
    expect([...nov.days.keys()]).toEqual([30]);
    expect((await monthHistory(store, 2026, 11)).visits).toHaveLength(0);
  });
});

describe('sessions of an exercise', () => {
  test('best set and 1RM over the history; a deleted visit leaves every number', async () => {
    const { store, logVisit, exerciseId } = await setup();
    await logVisit(at(10, 16), 'Upper', { 'Bench press': [[70, 8], [70, 7], [67.5, 8]] });
    await logVisit(at(10, 23), 'Upper', { 'Bench press': [[70, 8], [70, 8], [70, 7], [80, 2]] });
    await logVisit(at(10, 30), 'Upper', { 'Bench press': [[72.5, 8], [72.5, 7], [72.5, 7]] });
    const heavy = await logVisit(at(11, 1), 'Upper', { 'Bench press': [[90, 8]] });
    await deleteWorkout(store, heavy);

    const h = (await exerciseHistory(store, await exerciseId('Bench press')))!;
    expect(h.sessions).toHaveLength(3);
    expect(formatOneRm(h.summary.oneRm!)).toBe('91.8');
    expect(h.summary.bestWeight).toBe(80);
    expect(h.summary.sessions).toBe(3);
    expect((await newBestMap(store)).has(heavy)).toBe(false);
  });

  test('assisted pull-up: -15 is the best weight', async () => {
    const { store, logVisit, exerciseId } = await setup();
    await logVisit(at(10, 20), 'Back', { 'Assisted pull-up': [[-20, 8]] });
    await logVisit(at(10, 27), 'Back', { 'Assisted pull-up': [[-15, 8]] });
    const h = (await exerciseHistory(store, await exerciseId('Assisted pull-up')))!;
    expect(h.summary.mode).toBe('assisted');
    expect(h.summary.bestWeight).toBe(-15);
  });

  test('trained exercises: newest first, search, only done working sets count', async () => {
    const { store, logVisit } = await setup();
    await logVisit(at(10, 20), 'A', { Squat: [[100, 5]], 'Leg press': [[50, 10, 'W']] });
    await logVisit(at(10, 27), 'B', { 'Bench press': [[70, 8]] });
    const list = await trainedExercises(store);
    expect(list.map((x) => x.exercise.name)).toEqual(['Bench press', 'Squat']);
    expect((await trainedExercises(store, 'squ')).map((x) => x.exercise.name)).toEqual(['Squat']);
  });
});

describe('Repeat this workout', () => {
  test('copies any visit with empty sets of the same types', async () => {
    const { store, logVisit } = await setup();
    const old = await logVisit(at(10, 2), 'Legs', { Squat: [[40, 10, 'W'], [100, 8]], 'Leg press': [[120, 10]] });
    await logVisit(at(10, 9), 'Upper', { 'Bench press': [[70, 8]] });
    const copy = (await repeatWorkout(store, old))!;
    const tree = (await loadWorkout(store, copy.id))!;
    expect(tree.workout.name).toBe('Legs');
    expect(tree.workout.ended_at).toBeNull();
    expect(tree.exercises.map((b) => b.exercise.name)).toEqual(['Squat', 'Leg press']);
    expect(tree.exercises[0].sets.map((s) => [s.set_type, s.done, s.weight_kg])).toEqual([
      ['warm_up', 0, null],
      ['normal', 0, null],
    ]);
    // With a workout open, it is returned instead of a second one.
    expect((await repeatWorkout(store, old))!.id).toBe(copy.id);
  });
});
