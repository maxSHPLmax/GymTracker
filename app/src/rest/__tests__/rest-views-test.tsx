import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { randomUUID } from 'node:crypto';
import type { ReactNode } from 'react';

import { openNodeDriver } from '@/store/__testutils__/node-driver';
import { StoreContext } from '@/store/context';
import { Store } from '@/store/store';
import { WorkoutView } from '@/workout/workout-view';
import { addExercise, loadWorkout, searchExercises, startWorkout } from '@/workout/workouts';

import { getRestSwitches, getWarmUpRest, loadRestState } from '../rest';

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('@/components/confirm', () => ({ confirm: jest.fn(() => Promise.resolve(true)) }));

async function newStore() {
  const store = new Store(openNodeDriver(), { newId: () => randomUUID(), now: () => new Date() });
  await store.open();
  return store;
}

function wrap(store: Store) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
  };
}

const noop = () => {};

async function squatWorkout(store: Store) {
  const squat = (await searchExercises(store, 'Squat')).find((e) => e.name === 'Squat')!;
  const w = await startWorkout(store);
  await addExercise(store, w.id, squat.id);
  return { w, squat };
}

describe('rest bar and rest time sheet', () => {
  test('set the rest time from the chip, then a tick starts that rest; ±15 and Skip work', async () => {
    const store = await newStore();
    const { w, squat } = await squatWorkout(store);
    await render(<WorkoutView workoutId={w.id} onClose={noop} onAddExercise={noop} onDone={noop} />, { wrapper: wrap(store) });

    await fireEvent.press(await screen.findByLabelText('Rest time for Squat'));
    await fireEvent.press(await screen.findByText('2:00'));
    await fireEvent.press(screen.getByLabelText('Rest 15 seconds longer'));
    await fireEvent(screen.getByLabelText('Sound at the end'), 'valueChange', false);
    expect((await screen.findByLabelText('Warm-up rest time')).props.children).toBe('1:00');
    await fireEvent.press(screen.getByLabelText('Warm-up rest 15 seconds shorter'));
    await waitFor(async () => expect(await getWarmUpRest(store)).toBe(45));
    expect(screen.getByLabelText('Warm-up rest time').props.children).toBe('0:45');
    expect(screen.getByText('Used after every warm-up set, for all exercises.')).toBeTruthy();
    await waitFor(async () => expect((await store.get<{ rest_s: number } & { id: string; created_at: string; updated_at: string; deleted_at: null }>('exercise', squat.id))?.rest_s).toBe(135));
    await waitFor(async () => expect((await getRestSwitches(store)).sound).toBe(false));
    await fireEvent.press(screen.getByText('Done'));

    await fireEvent.press(screen.getByLabelText('Set 1 done'));
    expect(await screen.findByText('Rest · after Squat set 1')).toBeTruthy();
    const state = (await loadRestState(store))!;
    expect(state.endAt - state.startedAt).toBe(135000);

    await fireEvent.press(screen.getByLabelText('15 seconds more'));
    await waitFor(async () => expect((await loadRestState(store))!.totalMs).toBe(150000));
    await fireEvent.press(screen.getByText('Skip'));
    await waitFor(() => expect(screen.queryByText('Rest · after Squat set 1')).toBeNull());
  });

  test('when the rest is over the bar names the next set; unticking stops the rest', async () => {
    const store = await newStore();
    const { w } = await squatWorkout(store);
    await render(<WorkoutView workoutId={w.id} onClose={noop} onAddExercise={noop} onDone={noop} />, { wrapper: wrap(store) });

    await fireEvent.press(await screen.findByText('+ Add set'));
    await fireEvent.press(await screen.findByLabelText('Set 1 done'));
    expect(await screen.findByText('Rest · after Squat set 1')).toBeTruthy();

    // End the rest now: −15 until zero.
    for (let i = 0; i < 6; i++) await fireEvent.press(screen.getByLabelText('15 seconds less'));
    await act(async () => {
      await new Promise((r) => setTimeout(r, 1100));
    });
    expect(await screen.findByText('Go: Squat set 2')).toBeTruthy();
    await fireEvent.press(screen.getByText('Dismiss'));
    await waitFor(() => expect(screen.queryByText('Go: Squat set 2')).toBeNull());

    await fireEvent.press(screen.getByLabelText('Set 2 done'));
    expect(await screen.findByText('Rest · after Squat set 2')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Set 2 done'));
    await waitFor(async () => expect(await loadRestState(store)).toBeNull());
    expect((await loadWorkout(store, w.id))!.exercises[0].sets[1].done).toBe(0);
  });
});
