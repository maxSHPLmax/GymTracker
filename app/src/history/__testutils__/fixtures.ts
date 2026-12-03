/** Synthetic visits for the U4 tests: a store with a clock and a helper that logs a finished visit. */
import { randomUUID } from 'node:crypto';

import { openNodeDriver } from '@/store/__testutils__/node-driver';
import { Store } from '@/store/store';
import { addExercise, addSet, createExercise, finishWorkout, liveSets, renameWorkout, searchExercises, startWorkout, updateSet } from '@/workout/workouts';

/** [kg or null for body weight, reps, 'W' for a warm-up, false for a set not done] */
export type SetSpec = [number | null, number, ('W' | '')?, boolean?];

export async function setup(start = new Date(2026, 10, 30, 18, 0, 0)) {
  let t = start.getTime();
  const store = new Store(openNodeDriver(), { newId: () => randomUUID(), now: () => new Date(t) });
  await store.open();
  const setNow = (d: Date) => {
    t = d.getTime();
  };

  async function exerciseId(name: string): Promise<string> {
    const found = (await searchExercises(store, name)).find((e) => e.name === name);
    return found ? found.id : (await createExercise(store, name)).id;
  }

  /** Logs and finishes a visit that starts at `at` and lasts `minutes`. */
  async function logVisit(at: Date, name: string, exercises: Record<string, SetSpec[]>, minutes = 60): Promise<string> {
    setNow(at);
    const w = await startWorkout(store);
    await renameWorkout(store, w.id, name);
    for (const [exercise, sets] of Object.entries(exercises)) {
      const item = await addExercise(store, w.id, await exerciseId(exercise));
      for (const s of await liveSets(store, item.id)) await store.softDelete('set', s.id);
      for (const [kg, reps, type, done] of sets) {
        const s = await addSet(store, item.id, type === 'W' ? 'warm_up' : 'normal');
        await updateSet(store, s.id, { weight_kg: kg, reps, done: done !== false });
      }
    }
    setNow(new Date(at.getTime() + minutes * 60000));
    await finishWorkout(store, w.id);
    return w.id;
  }

  return { store, setNow, exerciseId, logVisit };
}
