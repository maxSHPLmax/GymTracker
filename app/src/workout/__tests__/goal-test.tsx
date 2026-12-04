/** U10 weekly goal (D39): the setting, the week summary, the Home tile and the sheet. */
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { randomUUID } from 'node:crypto';
import type { ReactNode } from 'react';

import { openNodeDriver } from '@/store/__testutils__/node-driver';
import { StoreContext } from '@/store/context';
import { Store } from '@/store/store';

import { HomeView } from '../home-view';
import { DEFAULT_WEEKLY_GOAL, getWeeklyGoal, setWeeklyGoal, weekSummary } from '../workouts';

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

describe('weekly goal', () => {
  test('3 by default, kept within 1 to 7, bad values give the default; the week summary uses it', async () => {
    const store = await newStore();
    expect(DEFAULT_WEEKLY_GOAL).toBe(3);
    expect(await getWeeklyGoal(store)).toBe(3);
    expect((await weekSummary(store)).goal).toBe(3);
    await setWeeklyGoal(store, 4);
    expect(await getWeeklyGoal(store)).toBe(4);
    expect((await weekSummary(store)).goal).toBe(4);
    await setWeeklyGoal(store, 0);
    expect(await getWeeklyGoal(store)).toBe(1);
    await setWeeklyGoal(store, 12);
    expect(await getWeeklyGoal(store)).toBe(7);
    await store.setSetting('weekly_goal', 'x');
    expect(await getWeeklyGoal(store)).toBe(3);
  });

  test('Home shows "0 / 3"; the sheet changes it, − stops at 1 and + at 7', async () => {
    const store = await newStore();
    await render(<HomeView onOpenWorkout={jest.fn()} />, { wrapper: wrap(store) });
    expect(await screen.findByText('0 / 3')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('0 of 3 visits this week. Change the weekly goal'));
    expect(await screen.findByText('Gym visits per week, Monday to Sunday.')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('One visit more'));
    await waitFor(async () => expect(await getWeeklyGoal(store)).toBe(4));
    expect(await screen.findByText('0 / 4')).toBeTruthy();

    for (let i = 0; i < 6; i++) await fireEvent.press(screen.getByLabelText('One visit more'));
    await waitFor(async () => expect(await getWeeklyGoal(store)).toBe(7));
    expect(screen.getByLabelText('One visit more')).toBeDisabled();

    for (let i = 0; i < 8; i++) await fireEvent.press(screen.getByLabelText('One visit fewer'));
    await waitFor(async () => expect(await getWeeklyGoal(store)).toBe(1));
    expect(screen.getByLabelText('One visit fewer')).toBeDisabled();
    await fireEvent.press(screen.getByText('Done'));
    expect(await screen.findByText('0 / 1')).toBeTruthy();
  });
});
