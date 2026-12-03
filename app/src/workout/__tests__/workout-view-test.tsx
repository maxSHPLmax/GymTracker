import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { randomUUID } from 'node:crypto';
import type { ReactNode } from 'react';

import { openNodeDriver } from '@/store/__testutils__/node-driver';
import { StoreContext } from '@/store/context';
import { Store } from '@/store/store';

import { WorkoutView } from '../workout-view';
import { addExercise, finishWorkout, loadWorkout, searchExercises, startWorkout, updateSet } from '../workouts';

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('@/components/confirm', () => ({ confirm: jest.fn(() => Promise.resolve(true)) }));

async function newStore() {
  const store = new Store(openNodeDriver(), { newId: () => randomUUID(), now: () => new Date() });
  await store.open();
  return store;
}

async function exerciseId(store: Store, name: string) {
  return (await searchExercises(store, name)).find((e) => e.name === name)!.id;
}

function wrap(store: Store) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
  };
}

const noop = () => {};

describe('Active workout screen', () => {
  test('shows exercises, sets and previous values', async () => {
    const store = await newStore();
    const old = await startWorkout(store);
    await addExercise(store, old.id, await exerciseId(store, 'Pull-up'));
    const oldSet = (await loadWorkout(store, old.id))!.exercises[0].sets[0];
    await updateSet(store, oldSet.id, { weight_kg: -20, reps: 8, done: true });
    await finishWorkout(store, old.id);

    const w = await startWorkout(store);
    await addExercise(store, w.id, await exerciseId(store, 'Pull-up'));
    await render(<WorkoutView workoutId={w.id} onClose={noop} onAddExercise={noop} onDone={noop} />, { wrapper: wrap(store) });

    expect(await screen.findByText('Pull-up')).toBeTruthy();
    expect(screen.getByText('-20 × 8')).toBeTruthy();
    expect(screen.getByLabelText('Workout time')).toBeTruthy();
  });

  test('typing a negative weight and reps and ticking done saves at once', async () => {
    const store = await newStore();
    const w = await startWorkout(store);
    await addExercise(store, w.id, await exerciseId(store, 'Dips'));
    await render(<WorkoutView workoutId={w.id} onClose={noop} onAddExercise={noop} onDone={noop} />, { wrapper: wrap(store) });

    await fireEvent.changeText(await screen.findByLabelText('Set 1 kg'), '-20');
    await fireEvent.changeText(screen.getByLabelText('Set 1 reps'), '8');
    await fireEvent.press(screen.getByLabelText('Set 1 done'));

    await waitFor(async () => {
      const set = (await loadWorkout(store, w.id))!.exercises[0].sets[0];
      expect(set).toMatchObject({ weight_kg: -20, reps: 8, done: 1 });
    });
  });

  test('add set, switch to warm-up, finish', async () => {
    const store = await newStore();
    const w = await startWorkout(store);
    await addExercise(store, w.id, await exerciseId(store, 'Squat'));
    const onDone = jest.fn();
    await render(<WorkoutView workoutId={w.id} onClose={noop} onAddExercise={noop} onDone={onDone} />, { wrapper: wrap(store) });

    await fireEvent.press(await screen.findByText('+ Add set'));
    expect(await screen.findByLabelText('Set 2')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Set 1'));
    expect(await screen.findByLabelText('Set W')).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('Set 1 kg'), '100');
    await fireEvent.changeText(screen.getByLabelText('Set 1 reps'), '5');
    await fireEvent.press(screen.getByLabelText('Set 1 done'));
    await waitFor(async () => {
      const sets = (await loadWorkout(store, w.id))!.exercises[0].sets;
      expect(sets.find((s) => s.set_type === 'normal')?.done).toBe(1);
    });

    await act(async () => {
      await fireEvent.press(screen.getByText('Finish'));
    });
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    const after = (await loadWorkout(store, w.id))!;
    expect(after.workout.ended_at).not.toBeNull();
    // The untouched warm-up set was removed on finish.
    expect(after.exercises[0].sets.map((s) => s.set_type)).toEqual(['normal']);
  });
});
