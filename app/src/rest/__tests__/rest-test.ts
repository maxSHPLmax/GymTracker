/**
 * @jest-environment node
 */
import { randomUUID } from 'node:crypto';

import { openNodeDriver } from '@/store/__testutils__/node-driver';
import { Store } from '@/store/store';
import { addPlanExercise, loadPlanDay } from '@/plan/plan';
import { Exercise, addExercise, addSet, loadWorkout, searchExercises, startWorkout, updateSet } from '@/workout/workouts';

import {
  DEFAULT_REST_S,
  RestState,
  adjustRest,
  clampRestSeconds,
  formatRest,
  formatRestChip,
  getRestSwitches,
  getWarmUpRest,
  setWarmUpRest,
  DEFAULT_WARM_UP_REST_S,
  isOver,
  loadRestState,
  nextOpenSet,
  overtimeMs,
  progress,
  remainingMs,
  restNames,
  restSecondsFor,
  setExerciseRest,
  setRestSwitch,
  shouldPlayInApp,
  skipRest,
  startRest,
} from '../rest';
import {
  RestNotifier,
  adjustCurrentRest,
  backgroundAlertsOff,
  beginRest,
  clearRest,
  dismissRest,
  setRestNotifier,
  skipCurrentRest,
  stopRestForSet,
} from '../service';

const T0 = new Date(2026, 11, 3, 23, 59, 30).getTime(); // 30 s before midnight

function rest(seconds = 90): RestState {
  return startRest(T0, { workoutId: 'w', setId: 's', exerciseId: 'x', exerciseName: 'Squat', setNo: 2, seconds });
}

describe('timer logic', () => {
  test('start, remaining, progress and overtime come from the end timestamp (across midnight)', () => {
    const r = rest(90);
    expect(remainingMs(r, T0)).toBe(90000);
    expect(remainingMs(r, T0 + 18000)).toBe(72000);
    expect(formatRest(remainingMs(r, T0 + 18000))).toBe('01:12');
    expect(progress(r, T0 + 18000)).toBeCloseTo(0.2);
    expect(isOver(r, T0 + 89999)).toBe(false);
    expect(isOver(r, T0 + 90000)).toBe(true);
    expect(overtimeMs(r, T0 + 98000)).toBe(8000);
    expect(formatRest(overtimeMs(r, T0 + 98000))).toBe('00:08');
  });

  test('a clock going backwards never shows more than the rest or negative time', () => {
    const r = rest(60);
    expect(remainingMs(r, T0 - 5000)).toBe(65000);
    expect(progress(r, T0 - 5000)).toBe(0);
    expect(overtimeMs(r, T0)).toBe(0);
  });

  test('+15 and −15 change the running rest; −15 stops at zero and ends it', () => {
    let r = rest(30);
    r = adjustRest(r, 15, T0 + 10000);
    expect(remainingMs(r, T0 + 10000)).toBe(35000);
    expect(r.totalMs).toBe(45000);
    r = adjustRest(r, -15, T0 + 30000);
    expect(remainingMs(r, T0 + 30000)).toBe(0);
    expect(isOver(r, T0 + 30000)).toBe(true);
    // An ended rest is not changed any more.
    expect(adjustRest(r, 15, T0 + 31000)).toBe(r);
  });

  test('the remaining time stays below 100 minutes', () => {
    let r = rest(90);
    for (let i = 0; i < 500; i++) r = adjustRest(r, 15, T0);
    expect(formatRest(remainingMs(r, T0))).toBe('99:59');
  });

  test('skip ends the rest at once and hides it', () => {
    const r = skipRest(rest(90), T0 + 1000);
    expect(isOver(r, T0 + 1000)).toBe(true);
    expect(r.dismissed).toBe(true);
  });

  test('rest seconds: own time, default 1:30, warm-up from the setting (1:00 by default); clamped to 0:15..5:00 in 15 s steps', () => {
    expect(restSecondsFor({ rest_s: null }, 'normal')).toBe(DEFAULT_REST_S);
    expect(restSecondsFor({ rest_s: 120 }, 'normal')).toBe(120);
    expect(restSecondsFor({ rest_s: 120 }, 'warm_up')).toBe(60);
    expect(DEFAULT_WARM_UP_REST_S).toBe(60);
    expect(restSecondsFor({ rest_s: 120 }, 'warm_up', 30)).toBe(30);
    expect(restSecondsFor({ rest_s: 120 }, 'normal', 30)).toBe(120);
    expect(clampRestSeconds(0)).toBe(15);
    expect(clampRestSeconds(301)).toBe(300);
    expect(clampRestSeconds(97)).toBe(90);
    expect(formatRestChip(90)).toBe('1:30');
    expect(formatRestChip(180)).toBe('3:00');
  });
});

async function newStore() {
  const store = new Store(openNodeDriver(), { newId: () => randomUUID(), now: () => new Date() });
  await store.open();
  return store;
}

async function exercise(store: Store, name: string): Promise<Exercise> {
  return (await searchExercises(store, name)).find((e) => e.name === name)!;
}

describe('in-app end alert', () => {
  test('plays when the app sees the end; not again on return after the Android notification rang', () => {
    const r = rest(90);
    const end = T0 + 90000;
    expect(shouldPlayInApp(r, end - 1, false, true)).toBe(false);
    expect(shouldPlayInApp(r, end + 1000, false, true)).toBe(true);
    expect(shouldPlayInApp(r, end + 1000, false, false)).toBe(false);
    expect(shouldPlayInApp(r, end + 60000, false, true)).toBe(false);
    expect(shouldPlayInApp(r, end + 60000, true, true)).toBe(true);
  });
});

describe('rest time per exercise and switches in the store', () => {
  test('the time belongs to the exercise: same in a later workout and in the plan', async () => {
    const store = await newStore();
    const squat = await exercise(store, 'Squat');
    expect(squat.rest_s).toBeNull();
    await setExerciseRest(store, squat.id, 120);

    const w = await startWorkout(store);
    await addExercise(store, w.id, squat.id);
    expect((await loadWorkout(store, w.id))!.exercises[0].exercise.rest_s).toBe(120);

    await addPlanExercise(store, 2, squat.id);
    expect((await loadPlanDay(store, 2)).exercises[0].exercise.rest_s).toBe(120);
    expect((await exercise(store, 'Pull-up')).rest_s).toBeNull();
  });

  test('sound and vibration are on until switched off', async () => {
    const store = await newStore();
    expect(await getRestSwitches(store)).toEqual({ sound: true, vibrate: true });
    await setRestSwitch(store, 'sound', false);
    expect(await getRestSwitches(store)).toEqual({ sound: false, vibrate: true });
  });
});

describe('next set to do', () => {
  test('same exercise first, then the following exercises, null when all are done', async () => {
    const store = await newStore();
    const w = await startWorkout(store);
    const sq = await addExercise(store, w.id, (await exercise(store, 'Squat')).id);
    await addSet(store, sq.id);
    await addExercise(store, w.id, (await exercise(store, 'Pull-up')).id);
    let tree = (await loadWorkout(store, w.id))!;
    const [s1, s2] = tree.exercises[0].sets;
    await updateSet(store, s1.id, { done: true, weight_kg: 80, reps: 8 });
    tree = (await loadWorkout(store, w.id))!;
    expect(nextOpenSet(tree, s1.id)).toMatchObject({ exerciseName: 'Squat', setNo: 2 });
    await updateSet(store, s2.id, { done: true });
    tree = (await loadWorkout(store, w.id))!;
    expect(nextOpenSet(tree, s2.id)).toMatchObject({ exerciseName: 'Pull-up', setNo: 1 });
    await updateSet(store, tree.exercises[1].sets[0].id, { done: true });
    tree = (await loadWorkout(store, w.id))!;
    expect(nextOpenSet(tree, s2.id)).toBeNull();
  });
});

describe('rest service with a mock notifier', () => {
  function mockNotifier(granted = true) {
    const calls: string[] = [];
    const n: RestNotifier = {
      prepare: jest.fn(async () => granted),
      show: jest.fn(async (s: RestState) => {
        calls.push(`show ${restNames(s).name} ${restNames(s).set} ${Math.round((s.endAt - s.startedAt) / 1000)}`);
      }),
      clear: jest.fn(async () => {
        calls.push('clear');
      }),
    };
    setRestNotifier(n);
    return { n, calls };
  }

  async function workoutWith(store: Store) {
    const squat = await exercise(store, 'Squat');
    await setExerciseRest(store, squat.id, 120);
    const w = await startWorkout(store);
    const item = await addExercise(store, w.id, squat.id);
    await addSet(store, item.id, 'warm_up');
    await addExercise(store, w.id, (await exercise(store, 'Pull-up')).id);
    const tree = (await loadWorkout(store, w.id))!;
    return { w, squat1: tree.exercises[0].sets[0], warm: tree.exercises[0].sets[1], pull1: tree.exercises[1].sets[0] };
  }

  test('warm-up rest setting: 1:00 by default, changed, kept within 0:15..5:00, bad values ignored', async () => {
    const store = await newStore();
    expect(await getWarmUpRest(store)).toBe(60);
    await setWarmUpRest(store, 30);
    expect(await getWarmUpRest(store)).toBe(30);
    await setWarmUpRest(store, 5);
    expect(await getWarmUpRest(store)).toBe(15);
    await setWarmUpRest(store, 999);
    expect(await getWarmUpRest(store)).toBe(300);
    await store.setSetting('rest_warmup_s', 'abc');
    expect(await getWarmUpRest(store)).toBe(60);
  });

  test('a tick starts the exercise rest and schedules; a new tick replaces it; warm-up rests 1:00, then the setting', async () => {
    const store = await newStore();
    const { calls } = mockNotifier();
    const { w, squat1, pull1, warm } = await workoutWith(store);

    await beginRest(store, w.id, squat1.id);
    let state = (await loadRestState(store))!;
    expect(state).toMatchObject({ exerciseName: 'Squat', setNo: 1, dismissed: false });
    expect(state.endAt - state.startedAt).toBe(120000);

    await beginRest(store, w.id, pull1.id);
    state = (await loadRestState(store))!;
    expect(state.endAt - state.startedAt).toBe(90000);

    await beginRest(store, w.id, warm.id);
    expect(calls).toEqual(['show Squat set 1 120', 'show Pull-up set 1 90', 'show Squat warm-up 60']);
    await setWarmUpRest(store, 30);
    await beginRest(store, w.id, warm.id);
    expect(calls.at(-1)).toBe('show Squat warm-up 30');
    await beginRest(store, w.id, squat1.id);
    expect(calls.at(-1)).toBe('show Squat set 1 120');
    expect(backgroundAlertsOff()).toBe(false);
  });

  test('±15, skip, dismiss, untick and finish keep the notifications in step', async () => {
    const store = await newStore();
    const { calls } = mockNotifier();
    const { w, squat1 } = await workoutWith(store);

    await beginRest(store, w.id, squat1.id);
    await adjustCurrentRest(store, 1);
    expect(calls.at(-1)).toBe('show Squat set 1 135');
    await skipCurrentRest(store);
    expect(calls.at(-1)).toBe('clear');
    expect((await loadRestState(store))!.dismissed).toBe(true);

    await beginRest(store, w.id, squat1.id);
    await stopRestForSet(store, 'another-set');
    expect(await loadRestState(store)).not.toBeNull();
    await stopRestForSet(store, squat1.id);
    expect(await loadRestState(store)).toBeNull();
    expect(calls.at(-1)).toBe('clear');

    await beginRest(store, w.id, squat1.id);
    await dismissRest(store);
    expect(calls.at(-1)).toBe('clear');

    await beginRest(store, w.id, squat1.id);
    await clearRest(store, 'other-workout');
    expect(await loadRestState(store)).not.toBeNull();
    await clearRest(store, w.id);
    expect(await loadRestState(store)).toBeNull();
    expect(calls.at(-1)).toBe('clear');
  });

  test('a refused permission or a failing notifier does not stop the countdown', async () => {
    const store = await newStore();
    const { n } = mockNotifier(false);
    (n.show as jest.Mock).mockRejectedValueOnce(new Error('no channel'));
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const { w, squat1 } = await workoutWith(store);
    await beginRest(store, w.id, squat1.id);
    expect(backgroundAlertsOff()).toBe(true);
    expect(await loadRestState(store)).not.toBeNull();
    warn.mockRestore();
  });
});
