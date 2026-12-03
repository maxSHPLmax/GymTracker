/**
 * @jest-environment node
 */
import { randomUUID } from 'node:crypto';

import { exerciseHistory } from '@/history/history';
import { addPlanExercise, loadPlanDay, openTodaysWorkout } from '@/plan/plan';
import { openNodeDriver } from '@/store/__testutils__/node-driver';
import { Store } from '@/store/store';
import { formatMinSec, formatPrevious, parseDuration } from '@/workout/format';
import { addExercise, finishWorkout, loadWorkout, startWorkout, updateSet, type Exercise } from '@/workout/workouts';

import {
  ExerciseNameError,
  addInOrder,
  createOwnExercise,
  exerciseMeta,
  getExercise,
  initials,
  lastResult,
  listExercises,
  recentExercises,
  removeOwnExercise,
  setHidden,
  toggleSelection,
  updateOwnExercise,
} from '../library';

async function setup() {
  let t = new Date(2026, 11, 2, 18, 0, 0).getTime();
  const store = new Store(openNodeDriver(), { newId: () => randomUUID(), now: () => new Date(t) });
  await store.open();
  return {
    store,
    advance: (minutes: number) => {
      t += minutes * 60000;
    },
  };
}

async function byName(store: Store, name: string): Promise<Exercise> {
  const e = (await listExercises(store, { text: name, includeHidden: true })).find((x) => x.name === name);
  if (!e) throw new Error(`No ${name}`);
  return e;
}

async function visit(store: Store, exerciseIds: string[], values: { weight_kg?: number | null; reps?: number | null; duration_s?: number | null }) {
  const w = await startWorkout(store);
  for (const id of exerciseIds) await addExercise(store, w.id, id);
  const tree = (await loadWorkout(store, w.id))!;
  for (const b of tree.exercises) for (const s of b.sets) await updateSet(store, s.id, { ...values, done: true });
  await finishWorkout(store, w.id);
  return w;
}

describe('built-in exercises after migration 6', () => {
  test('equipment is set, Push-up is reps only, Plank is a timed core exercise', async () => {
    const { store } = await setup();
    expect((await byName(store, 'Bench press')).equipment).toBe('barbell');
    expect((await byName(store, 'Lat pulldown')).equipment).toBe('cable');
    const pushUp = await byName(store, 'Push-up');
    expect(pushUp.kind).toBe('reps');
    expect(exerciseMeta(pushUp)).toBe('Chest · body weight · reps only');
    const plank = await byName(store, 'Plank');
    expect([plank.kind, plank.muscle_group, plank.is_custom]).toEqual(['time', 'Core', 0]);
    expect(exerciseMeta(plank)).toBe('Core · body weight · time');
    const noEquipment = await store.select('SELECT name FROM exercise WHERE equipment IS NULL');
    expect(noEquipment).toEqual([]);
    // Same fixed time on every device, so sync neither undoes nor doubles the change.
    expect(pushUp.updated_at).toBe('2026-12-03T00:00:01.000Z');
  });
});

describe('library list and own exercises', () => {
  test('acceptance 1: a new own exercise is in the library, under Mine, and usable in a workout and the plan', async () => {
    const { store } = await setup();
    const own = await createOwnExercise(store, { name: ' Band  face pull ', muscle_group: 'Shoulders', equipment: 'cable', kind: 'weight_reps' });
    expect(own.name).toBe('Band face pull');
    expect((await listExercises(store)).map((e) => e.name)).toContain('Band face pull');
    expect((await listExercises(store, { group: 'Mine' })).map((e) => e.name)).toEqual(['Band face pull']);
    expect((await listExercises(store, { group: 'Shoulders' })).map((e) => e.name)).toContain('Band face pull');
    expect((await listExercises(store, { group: 'Legs' })).map((e) => e.name)).not.toContain('Band face pull');
    const w = await startWorkout(store);
    await addExercise(store, w.id, own.id);
    expect((await loadWorkout(store, w.id))!.exercises[0].exercise.name).toBe('Band face pull');
    await addPlanExercise(store, 1, own.id);
    expect((await loadPlanDay(store, 1)).exercises[0].exercise.name).toBe('Band face pull');
  });

  test('names are unique among exercises, case ignored; a removed one frees its name', async () => {
    const { store } = await setup();
    await expect(createOwnExercise(store, { name: 'face PULL', muscle_group: null, equipment: null, kind: 'weight_reps' })).rejects.toThrow(
      ExerciseNameError,
    );
    await expect(createOwnExercise(store, { name: '  ', muscle_group: null, equipment: null, kind: 'weight_reps' })).rejects.toThrow(
      'An exercise needs a name.',
    );
    const a = await createOwnExercise(store, { name: 'Sled push', muscle_group: 'Legs', equipment: 'other', kind: 'time' });
    const b = await createOwnExercise(store, { name: 'Sled pull', muscle_group: 'Legs', equipment: 'other', kind: 'time' });
    await expect(updateOwnExercise(store, b.id, { name: 'SLED PUSH', muscle_group: 'Legs', equipment: 'other', kind: 'time' })).rejects.toThrow(
      '“Sled push” already exists. Choose another name.',
    );
    await updateOwnExercise(store, a.id, { name: 'Sled push', muscle_group: 'Legs', equipment: 'other', kind: 'time' }); // its own name is fine
    await removeOwnExercise(store, a.id);
    await createOwnExercise(store, { name: 'Sled push', muscle_group: 'Legs', equipment: 'other', kind: 'time' });
  });

  test('acceptance 2: renaming shows in old visits and charts; removing keeps old visits readable and drops it from the plan', async () => {
    const { store, advance } = await setup();
    const own = await createOwnExercise(store, { name: 'Cable fly', muscle_group: 'Chest', equipment: 'cable', kind: 'weight_reps' });
    const old = await visit(store, [own.id], { weight_kg: 20, reps: 12 });
    advance(60);
    await updateOwnExercise(store, own.id, { name: 'Low cable fly', muscle_group: 'Chest', equipment: 'cable', kind: 'weight_reps' });
    expect((await loadWorkout(store, old.id))!.exercises[0].exercise.name).toBe('Low cable fly');
    expect((await exerciseHistory(store, own.id))!.exercise.name).toBe('Low cable fly');
    await addPlanExercise(store, 3, own.id);

    await removeOwnExercise(store, own.id);
    expect((await listExercises(store, { includeHidden: true })).map((e) => e.name)).not.toContain('Low cable fly');
    const tree = (await loadWorkout(store, old.id))!;
    expect(tree.exercises[0].exercise.name).toBe('Low cable fly');
    expect(tree.exercises[0].sets[0]).toMatchObject({ weight_kg: 20, reps: 12 });
    expect((await loadPlanDay(store, 3)).exercises).toEqual([]);
  });

  test('acceptance 3: built-in exercises cannot be removed or renamed, can be hidden; hidden leaves the picker, not history', async () => {
    const { store } = await setup();
    const ext = await byName(store, 'Leg extension');
    const old = await visit(store, [ext.id], { weight_kg: 40, reps: 10 });
    await expect(removeOwnExercise(store, ext.id)).rejects.toThrow('Built-in exercises can only be hidden.');
    await expect(updateOwnExercise(store, ext.id, { name: 'Knee extension', muscle_group: 'Legs', equipment: 'machine', kind: 'weight_reps' })).rejects.toThrow(
      'Built-in exercises change only their rest time.',
    );
    await setHidden(store, ext.id, true);
    expect((await listExercises(store)).map((e) => e.name)).not.toContain('Leg extension');
    expect((await recentExercises(store)).map((e) => e.name)).not.toContain('Leg extension');
    const tab = await listExercises(store, { includeHidden: true });
    expect(tab.find((e) => e.name === 'Leg extension')?.hidden_at).toBeTruthy();
    expect((await loadWorkout(store, old.id))!.exercises[0].exercise.name).toBe('Leg extension');
    expect(await exerciseHistory(store, ext.id)).not.toBeNull();
    await setHidden(store, ext.id, false);
    expect((await listExercises(store)).map((e) => e.name)).toContain('Leg extension');
    const own = await createOwnExercise(store, { name: 'Wrist roller', muscle_group: 'Arms', equipment: 'other', kind: 'reps' });
    await expect(setHidden(store, own.id, true)).rejects.toThrow('Own exercises are removed, not hidden.');
  });

  test('Recent lists the exercises of the latest visits, newest first, each once', async () => {
    const { store, advance } = await setup();
    const [squat, bench, row] = await Promise.all(['Squat', 'Bench press', 'Barbell row'].map((n) => byName(store, n)));
    await visit(store, [squat.id, bench.id], { weight_kg: 60, reps: 5 });
    advance(24 * 60);
    await visit(store, [row.id, squat.id], { weight_kg: 50, reps: 8 });
    expect((await recentExercises(store)).map((e) => e.name)).toEqual(['Barbell row', 'Squat', 'Bench press']);
    expect((await recentExercises(store, 2)).map((e) => e.name)).toEqual(['Barbell row', 'Squat']);
  });

  test('last result: working sets of the last finished visit', async () => {
    const { store } = await setup();
    const squat = await byName(store, 'Squat');
    expect(await lastResult(store, squat.id)).toBeNull();
    await visit(store, [squat.id], { weight_kg: 100, reps: 5 });
    const last = await lastResult(store, squat.id);
    expect(last?.sets.map((s) => [s.weight_kg, s.reps])).toEqual([[100, 5]]);
  });
});

describe('picker selection', () => {
  test('acceptance 4: three picked exercises are added in the order picked, in one step', async () => {
    const { store } = await setup();
    const [a, b, c] = await Promise.all(['Squat', 'Bench press', 'Deadlift'].map((n) => byName(store, n)));
    let sel: string[] = [];
    for (const id of [c.id, a.id, b.id, a.id, a.id]) sel = toggleSelection(sel, id); // a: on, off, on again
    expect(sel).toEqual([c.id, b.id, a.id]);
    const w = await startWorkout(store);
    await addInOrder(sel, (id) => addExercise(store, w.id, id));
    expect((await loadWorkout(store, w.id))!.exercises.map((x) => x.exercise.name)).toEqual(['Deadlift', 'Bench press', 'Squat']);
  });

  test('initials for the badge', () => {
    expect(initials('Back squat')).toBe('BS');
    expect(initials('Plank')).toBe('P');
    expect(initials('Push-up')).toBe('PU');
  });
});

describe('timed and reps-only exercises', () => {
  test('the duration field reads m:ss or seconds', () => {
    expect(parseDuration('1:15')).toBe(75);
    expect(parseDuration('75')).toBe(75);
    expect(parseDuration('0:45')).toBe(45);
    expect(parseDuration('1.30')).toBe(90);
    expect(parseDuration('')).toBeNull();
    expect(parseDuration('1:')).toBeUndefined();
    expect(parseDuration('1:7')).toBeUndefined();
    expect(parseDuration('1:75')).toBeUndefined();
    expect(formatMinSec(75)).toBe('1:15');
    expect(formatPrevious({ weight_kg: null, reps: null, duration_s: 75 }, 'time')).toBe('1:15');
    expect(formatPrevious({ weight_kg: null, reps: 12 }, 'reps')).toBe('12');
    expect(formatPrevious({ weight_kg: 60, reps: 8 })).toBe('60 × 8');
  });

  test('acceptance 5: a plank set of 1:15 saves as 75 s and shows as best time; no volume or 1RM', async () => {
    const { store } = await setup();
    const plank = await byName(store, 'Plank');
    await visit(store, [plank.id], { duration_s: parseDuration('1:15') });
    const h = (await exerciseHistory(store, plank.id))!;
    expect(h.sessions[0].sets[0].duration_s).toBe(75);
    expect(h.summary.mode).toBe('time');
    expect(h.summary.bestDuration).toBe(75);
    expect(h.summary.oneRm).toBeNull();
  });

  test('planned sets keep a target time, and a planned workout copies it', async () => {
    const { store } = await setup();
    const plank = await byName(store, 'Plank');
    await visit(store, [plank.id], { duration_s: 60 });
    await addPlanExercise(store, 3, plank.id);
    const day = await loadPlanDay(store, 3);
    expect(day.exercises[0].sets[0].duration_s).toBe(60);
    const w = await openTodaysWorkout(store); // Wed 2 Dec 2026 is weekday 3
    expect((await loadWorkout(store, w!.id))!.exercises[0].sets[0].duration_s).toBe(60);
  });

  test('getExercise reads removed exercises too (old visits)', async () => {
    const { store } = await setup();
    const own = await createOwnExercise(store, { name: 'Neck curl', muscle_group: null, equipment: null, kind: 'reps' });
    await removeOwnExercise(store, own.id);
    expect((await getExercise(store, own.id))?.deleted_at).toBeTruthy();
  });
});
