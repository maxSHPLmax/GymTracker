/**
 * U2 rest timer actions: start on a tick, ±15, Skip, Dismiss, stop on untick, clear on Finish or
 * Discard. Each action saves the rest in the store and tells the notifier (Android notifications;
 * nothing on web). Screens read the rest with loadRestState and refresh on notifyChange.
 */
import { notifyChange } from '@/store/context';
import type { Store } from '@/store/store';
import { loadWorkout, type Exercise } from '@/workout/workouts';

import {
  ADJUST_S,
  NextSet,
  RestState,
  adjustRest,
  getRestSwitches,
  isOver,
  loadRestState,
  nextOpenSet,
  restSecondsFor,
  getWarmUpRest,
  saveRestState,
  setPlaceIn,
  skipRest,
  startRest,
  type RestSwitches,
} from './rest';

export interface RestNotifier {
  /** Sets up channels and asks for the permission when needed. True when alerts in the background work. */
  prepare(): Promise<boolean>;
  /** Shows the resting notification and schedules the end alert, replacing earlier ones. */
  show(state: RestState, next: NextSet | null, switches: RestSwitches): Promise<void>;
  /** Removes the resting notification and the scheduled end alert. */
  clear(): Promise<void>;
}

const noNotifier: RestNotifier = {
  prepare: async () => false,
  show: async () => {},
  clear: async () => {},
};

let notifier: RestNotifier = noNotifier;
let alertsOff = false;

export function setRestNotifier(n: RestNotifier): void {
  notifier = n;
}

/** True after the notification permission was refused; the bar says so. */
export function backgroundAlertsOff(): boolean {
  return alertsOff;
}

async function publish(store: Store, state: RestState | null) {
  await saveRestState(store, state);
  notifyChange();
  try {
    if (!state || state.dismissed || isOver(state, Date.now())) {
      await notifier.clear();
    } else {
      const tree = await loadWorkout(store, state.workoutId);
      const next = tree ? nextOpenSet(tree, state.setId) : null;
      await notifier.show(state, next, await getRestSwitches(store));
    }
  } catch (e) {
    // The in-app countdown works without notifications.
    console.warn('Rest notification failed', e);
  }
}

/** A set was ticked done: start (or restart) the rest with its exercise's time. Cardio sets start none. */
export async function beginRest(store: Store, workoutId: string, setId: string): Promise<RestState | null> {
  const tree = await loadWorkout(store, workoutId);
  if (!tree) return null;
  const block = tree.exercises.find((b) => b.sets.some((s) => s.id === setId));
  const set = block?.sets.find((s) => s.id === setId);
  const where = setPlaceIn(tree, setId);
  if (!block || !set || !where) return null;
  const exercise = (await store.get<Exercise>('exercise', block.exercise.id, true)) ?? block.exercise;
  // U9 (D37): no rest timer after a cardio set; a rest that is running keeps running.
  if (exercise.kind === 'cardio') return null;
  const state = startRest(Date.now(), {
    workoutId,
    setId,
    ...where,
    seconds: restSecondsFor(exercise, set.set_type, await getWarmUpRest(store)),
  });
  try {
    alertsOff = !(await notifier.prepare());
  } catch {
    alertsOff = true;
  }
  await publish(store, state);
  return state;
}

export async function adjustCurrentRest(store: Store, sign: 1 | -1): Promise<void> {
  const state = await loadRestState(store);
  if (!state || state.dismissed) return;
  await publish(store, adjustRest(state, sign * ADJUST_S, Date.now()));
}

export async function skipCurrentRest(store: Store): Promise<void> {
  const state = await loadRestState(store);
  if (!state) return;
  await publish(store, skipRest(state, Date.now()));
}

/** Hides the green "rest over" bar. */
export async function dismissRest(store: Store): Promise<void> {
  const state = await loadRestState(store);
  if (!state) return;
  await publish(store, { ...state, dismissed: true });
}

/** A set was unticked: the rest it started stops. */
export async function stopRestForSet(store: Store, setId: string): Promise<void> {
  const state = await loadRestState(store);
  if (state && state.setId === setId) await publish(store, null);
}

/** Finish or Discard: no rest and no stray notification for this workout. */
export async function clearRest(store: Store, workoutId?: string): Promise<void> {
  const state = await loadRestState(store);
  if (state && (!workoutId || state.workoutId === workoutId)) await publish(store, null);
  else if (!state) await notifier.clear().catch(() => {});
}

/** The language changed (U13): a running rest gets its notifications again in the new language. */
export async function relabelRest(store: Store): Promise<void> {
  const state = await loadRestState(store);
  if (state && !state.dismissed && !isOver(state, Date.now())) await publish(store, state);
}

/** On app start and return to the foreground: drop notifications of a rest that has ended meanwhile. */
export async function refreshRestNotifications(store: Store): Promise<void> {
  const state = await loadRestState(store);
  if (!state || state.dismissed || isOver(state, Date.now())) await notifier.clear().catch(() => {});
}
