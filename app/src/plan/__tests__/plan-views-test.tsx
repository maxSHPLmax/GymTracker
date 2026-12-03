import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { randomUUID } from 'node:crypto';
import type { ReactNode } from 'react';

import { openNodeDriver } from '@/store/__testutils__/node-driver';
import { StoreContext, notifyChange } from '@/store/context';
import { Store } from '@/store/store';
import { HomeView } from '@/workout/home-view';
import { WorkoutView } from '@/workout/workout-view';
import { activeWorkout, loadWorkout, searchExercises } from '@/workout/workouts';

import { addPlanExercise, loadPlanDay, openTodaysWorkout, renamePlanDay, weekdayOf } from '../plan';
import { PlanDayView } from '../plan-day-view';
import { PlanView } from '../plan-view';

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
const today = weekdayOf(new Date());
const tomorrow = ((today % 7) + 1) as typeof today;

async function planToday(store: Store) {
  await renamePlanDay(store, today, 'Legs and back');
  await addPlanExercise(store, today, await exerciseId(store, 'Squat'));
  await addPlanExercise(store, today, await exerciseId(store, 'Pull-up'));
}

describe('Plan tab', () => {
  test('shows seven days, today planned, others rest; tapping a day opens it', async () => {
    const store = await newStore();
    await planToday(store);
    const onOpenDay = jest.fn();
    await render(<PlanView onOpenDay={onOpenDay} />, { wrapper: wrap(store) });

    expect(await screen.findByText('Legs and back')).toBeTruthy();
    expect(screen.getByText('Today · 2 exercises · 2 sets')).toBeTruthy();
    expect(screen.getAllByText('Rest')).toHaveLength(6);
    expect(screen.getByText('1 workout planned · tap a day to edit')).toBeTruthy();
    await fireEvent.press(screen.getByText('Legs and back'));
    expect(onOpenDay).toHaveBeenCalledWith(today);
  });
});

describe('Edit a planned day', () => {
  test('switch a rest day to Workout, name it, set a negative target, add a set, warm-up', async () => {
    const store = await newStore();
    await render(<PlanDayView weekday={tomorrow} onBack={noop} onAddExercise={noop} />, { wrapper: wrap(store) });
    expect(await screen.findByText(/Switch to Workout to plan exercises/)).toBeTruthy();

    await fireEvent.press(screen.getByText('Workout'));
    const name = await screen.findByLabelText('Workout name');
    await fireEvent.changeText(name, 'Upper');
    await fireEvent(name, 'blur');
    await waitFor(async () => expect((await loadPlanDay(store, tomorrow)).day?.name).toBe('Upper'));

    await addPlanExercise(store, tomorrow, await exerciseId(store, 'Pull-up'));
    await act(async () => notifyChange());
    await fireEvent.changeText(await screen.findByLabelText('Pull-up set 1 kg'), '-20');
    await fireEvent.changeText(screen.getByLabelText('Pull-up set 1 reps'), '8');
    await fireEvent.press(screen.getByLabelText('Add set to Pull-up'));
    await fireEvent.press(await screen.findByLabelText('Pull-up set 1'));

    await waitFor(async () => {
      const sets = (await loadPlanDay(store, tomorrow)).exercises[0].sets;
      expect(sets.map((s) => [s.set_type, s.weight_kg, s.reps])).toEqual([
        ['warm_up', -20, 8],
        ['normal', -20, 8],
      ]);
    });
  });
});

describe('Home and the workout before Start', () => {
  test("Home offers today's plan; opening it gives a ready workout that Start begins", async () => {
    const store = await newStore();
    await planToday(store);
    const onOpenWorkout = jest.fn();
    await render(<HomeView onOpenWorkout={onOpenWorkout} />, { wrapper: wrap(store) });

    expect(await screen.findByText("Today's plan")).toBeTruthy();
    expect(screen.getByText('Squat, Pull-up')).toBeTruthy();
    expect(screen.getByText('Start an empty workout')).toBeTruthy();
    await fireEvent.press(screen.getByText("Open today's workout"));
    await waitFor(() => expect(onOpenWorkout).toHaveBeenCalled());
    const w = (await activeWorkout(store))!;
    expect(w.status).toBe('ready');
  });

  test('ready workout: no clock, done disabled, save to plan, Start, Discard', async () => {
    const store = await newStore();
    await planToday(store);
    const w = (await openTodaysWorkout(store))!;
    const onDone = jest.fn();
    await render(<WorkoutView workoutId={w.id} onClose={noop} onAddExercise={noop} onDone={onDone} />, { wrapper: wrap(store) });

    expect(await screen.findByText('Not started · today only')).toBeTruthy();
    expect(screen.queryByLabelText('Workout time')).toBeNull();
    expect(screen.queryByText('Finish')).toBeNull();

    await fireEvent.press(screen.getAllByLabelText('Set 1 done')[0]);
    expect((await loadWorkout(store, w.id))!.exercises[0].sets[0].done).toBe(0);

    await fireEvent.changeText(screen.getAllByLabelText('Set 1 kg')[0], '90');
    const dayName = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][today - 1];
    await fireEvent.press(screen.getByText(`Save changes to ${dayName}'s plan`));
    await waitFor(async () => expect((await loadPlanDay(store, today)).exercises[0].sets[0].weight_kg).toBe(90));
    expect(await screen.findByText(`Saved to ${dayName}'s plan`)).toBeTruthy();

    await fireEvent.press(screen.getByText('Start workout'));
    expect(await screen.findByLabelText('Workout time')).toBeTruthy();
    expect(screen.getByText('Finish')).toBeTruthy();
    await fireEvent.press(screen.getAllByLabelText('Set 1 done')[0]);
    await waitFor(async () => expect((await loadWorkout(store, w.id))!.exercises[0].sets[0].done).toBe(1));
  });

  test('Discard removes the ready workout', async () => {
    const store = await newStore();
    await planToday(store);
    const w = (await openTodaysWorkout(store))!;
    const onDone = jest.fn();
    await render(<WorkoutView workoutId={w.id} onClose={noop} onAddExercise={noop} onDone={onDone} />, { wrapper: wrap(store) });
    await fireEvent.press(await screen.findByText('Discard'));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(await activeWorkout(store)).toBeNull();
  });
});
