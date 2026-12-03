import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { StoreContext } from '@/store/context';
import type { Store } from '@/store/store';
import { activeWorkout, loadWorkout } from '@/workout/workouts';

import { setup } from '../__testutils__/fixtures';
import { ExerciseProgressView } from '../exercise-progress-view';
import { HistoryView } from '../history-view';
import { ProgressView } from '../progress-view';
import { VisitView } from '../visit-view';

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('@/components/confirm', () => ({ confirm: jest.fn(() => Promise.resolve(true)) }));

function wrap(store: Store) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
  };
}

const at = (month: number, day: number) => new Date(2026, month, day, 18, 0, 0);
const now = () => new Date(2026, 11, 3, 12, 0, 0);

async function benchHistory() {
  const f = await setup();
  await f.logVisit(at(10, 16), 'Upper body', { 'Bench press': [[70, 8], [70, 7], [67.5, 8]] });
  await f.logVisit(at(10, 23), 'Upper body', { 'Bench press': [[70, 8], [70, 8], [70, 7], [80, 2]] });
  const last = await f.logVisit(at(10, 30), 'Upper body', {
    'Bench press': [[40, 10, 'W'], [72.5, 8], [72.5, 7], [72.5, 7]],
    'Assisted pull-up': [[-20, 8], [-15, 8]],
  });
  return { ...f, last };
}

describe('History tab', () => {
  test('month title with the count, trained days, the visits and New best; a day opens its visit', async () => {
    const { store, last } = await benchHistory();
    const onOpenVisit = jest.fn();
    await render(<HistoryView onOpenVisit={onOpenVisit} now={now} />, { wrapper: wrap(store) });

    // December is empty; go back to November.
    expect(await screen.findByText('December 2026 · 0 visits')).toBeTruthy();
    expect(screen.getByLabelText('Next month')).toBeDisabled();
    await fireEvent.press(screen.getByLabelText('Previous month'));
    expect(await screen.findByText('November 2026 · 3 visits')).toBeTruthy();
    expect(screen.getAllByText('New best')).toHaveLength(1); // 23 Nov only equals 16 Nov
    expect(screen.getByLabelText('30 November 2026, trained')).toBeTruthy();
    expect(screen.queryByLabelText('29 November 2026, trained')).toBeNull();

    await fireEvent.press(screen.getByLabelText('30 November 2026, trained'));
    expect(onOpenVisit).toHaveBeenCalledWith(last);
  });
});

describe('Visit details', () => {
  test('done sets with W for warm-ups, New best 1RM, rename, repeat and delete', async () => {
    const { store, last } = await benchHistory();
    const onBack = jest.fn();
    const onOpenWorkout = jest.fn();
    await render(<VisitView workoutId={last} onBack={onBack} onOpenWorkout={onOpenWorkout} />, { wrapper: wrap(store) });

    expect(await screen.findByText('Upper body')).toBeTruthy();
    expect(screen.getByText('History · Mon 30 Nov')).toBeTruthy();
    expect(screen.getByText('18:00 to 19:00')).toBeTruthy();
    expect(screen.getByText('W')).toBeTruthy();
    expect(screen.getByText('40 kg × 10')).toBeTruthy();
    expect(screen.getByText('-15 kg × 8')).toBeTruthy();
    expect(screen.getAllByText('New best 1RM')).toHaveLength(1);

    await fireEvent.press(screen.getByLabelText('Visit options'));
    await fireEvent.press(screen.getByText('Rename'));
    await fireEvent.changeText(screen.getByLabelText('Visit name'), 'Push day');
    await fireEvent(screen.getByLabelText('Visit name'), 'submitEditing');
    expect(await screen.findByText('Push day')).toBeTruthy();

    await fireEvent.press(screen.getByText('Repeat this workout'));
    await waitFor(() => expect(onOpenWorkout).toHaveBeenCalled());
    const copy = (await activeWorkout(store))!;
    expect(onOpenWorkout).toHaveBeenCalledWith(copy.id);
    expect((await loadWorkout(store, copy.id))!.exercises).toHaveLength(2);

    await fireEvent.press(screen.getByLabelText('Visit options'));
    await fireEvent.press(screen.getByText('Delete visit'));
    await waitFor(() => expect(onBack).toHaveBeenCalled());
    expect((await store.get('workout', last))).toBeNull();
  });
});

describe('Progress', () => {
  test('the list shows trained exercises with their headline; the page shows the mock numbers', async () => {
    const { store, exerciseId } = await benchHistory();
    const onOpenExercise = jest.fn();
    await render(<ProgressView onOpenExercise={onOpenExercise} />, { wrapper: wrap(store) });
    expect(await screen.findByText('91.8')).toBeTruthy();
    expect(screen.getByText('-15')).toBeTruthy();
    expect(screen.getByText('Chest · 3 sessions')).toBeTruthy();
    await fireEvent.press(screen.getByText('Bench press'));
    const bench = await exerciseId('Bench press');
    expect(onOpenExercise).toHaveBeenCalledWith(bench);
  });

  test('exercise page: best set, 1RM, heaviest, chart views, range and recent sessions', async () => {
    const { store, exerciseId } = await benchHistory();
    await render(<ExerciseProgressView exerciseId={await exerciseId('Bench press')} onBack={() => {}} now={now} />, { wrapper: wrap(store) });

    expect(await screen.findByText('72.5 × 8')).toBeTruthy();
    expect(screen.getByText('91.8 kg')).toBeTruthy();
    expect(screen.getByText('80 kg')).toBeTruthy();
    expect(screen.getByText('1RM 91.8')).toBeTruthy();
    expect(screen.getByText('72.5 × 8, 72.5 × 7, 72.5 × 7')).toBeTruthy();
    expect(screen.getByLabelText(/Est\. 1RM went from .* to 91\.8 kg over 3 sessions/)).toBeTruthy();

    await fireEvent.press(screen.getByText('Volume'));
    expect(screen.getByLabelText(/Volume went from/)).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Range: 3 months'));
    await fireEvent.press(screen.getByText('1 month'));
    expect(screen.getByLabelText('Range: 1 month')).toBeTruthy();
    expect(screen.getByLabelText(/over 2 sessions|over 3 sessions/)).toBeTruthy();
  });

  test('assisted exercise page with one session shows it without a broken chart', async () => {
    const { store, exerciseId } = await benchHistory();
    await render(<ExerciseProgressView exerciseId={await exerciseId('Assisted pull-up')} onBack={() => {}} now={now} />, {
      wrapper: wrap(store),
    });
    expect((await screen.findAllByText('Best weight')).length).toBeGreaterThan(0);
    expect(screen.getByText('-15 kg')).toBeTruthy();
    expect(screen.queryByText('Est. 1RM')).toBeNull();
    expect(screen.getByLabelText('Best weight -15 kg in one session')).toBeTruthy();
  });
});
