/**
 * U2 rest timer (D26): pure timer logic, the rest time per exercise, the sound and vibration
 * switches, and the running rest kept in the store so it survives the app being killed.
 * The end time is an absolute timestamp; everything else is computed from it.
 */
import type { Store } from '@/store/store';
import type { Exercise, SetType, WorkoutTree } from '@/workout/workouts';

export const DEFAULT_REST_S = 90;
/** U8 (D35): warm-up sets rest this long, one setting for all exercises, editable in the rest sheet. */
export const DEFAULT_WARM_UP_REST_S = 60;
export const MIN_REST_S = 15;
export const MAX_REST_S = 300;
export const REST_PRESETS_S = [60, 90, 120, 180];
export const ADJUST_S = 15;
/**
 * Vibration at the end of a rest, in ms (wait, on, off, on, ...): three pairs that follow the three
 * beep pairs of rest_end.wav (U8, about 3 s; made by scripts/make-rest-sound.js).
 */
export const REST_END_VIBRATION = [0, 250, 80, 350, 300, 250, 80, 350, 300, 250, 80, 350];
/** The bar shows mm:ss, so a running rest stays below 100 minutes. */
const MAX_REMAINING_MS = (99 * 60 + 59) * 1000;

export interface RestState {
  workoutId: string;
  /** The set whose tick started the rest. */
  setId: string;
  exerciseName: string;
  /** "set 2" or "warm-up". */
  setLabel: string;
  /** Planned length in ms, after ±15 (for the progress bar). */
  totalMs: number;
  startedAt: number;
  endAt: number;
  /** Rest over and the green bar was dismissed. */
  dismissed: boolean;
}

// ---------- pure logic ----------

export function restSecondsFor(
  exercise: Pick<Exercise, 'rest_s'>,
  setType: SetType,
  warmUpS: number = DEFAULT_WARM_UP_REST_S,
): number {
  if (setType === 'warm_up') return warmUpS;
  return exercise.rest_s ?? DEFAULT_REST_S;
}

export function clampRestSeconds(s: number): number {
  return Math.min(MAX_REST_S, Math.max(MIN_REST_S, Math.round(s / 15) * 15));
}

export function startRest(
  now: number,
  p: { workoutId: string; setId: string; exerciseName: string; setLabel: string; seconds: number },
): RestState {
  const totalMs = p.seconds * 1000;
  return {
    workoutId: p.workoutId,
    setId: p.setId,
    exerciseName: p.exerciseName,
    setLabel: p.setLabel,
    totalMs,
    startedAt: now,
    endAt: now + totalMs,
    dismissed: false,
  };
}

export function remainingMs(state: RestState, now: number): number {
  return Math.max(0, state.endAt - now);
}

export function isOver(state: RestState, now: number): boolean {
  return now >= state.endAt;
}

/** The in-app alert counts as on time this long after the end; later, the rest ended unseen. */
export const IN_APP_ALERT_GRACE_MS = 3000;

/**
 * Whether the rest bar plays the end alert. On Android the end notification already rang when the
 * rest ended with the screen off or the app in the background, so returning to the app must not
 * ring a second time: the bar plays only when it sees the end itself (app active, end just now).
 * On web there is no notification, so the open tab always plays.
 */
export function shouldPlayInApp(state: RestState, now: number, web: boolean, appActive: boolean): boolean {
  if (!isOver(state, now)) return false;
  if (web) return true;
  return appActive && overtimeMs(state, now) <= IN_APP_ALERT_GRACE_MS;
}

/** Time since the rest ended. */
export function overtimeMs(state: RestState, now: number): number {
  return Math.max(0, now - state.endAt);
}

/** Share of the rest used, 0..1, for the progress bar. */
export function progress(state: RestState, now: number): number {
  if (state.totalMs <= 0) return 1;
  return Math.min(1, Math.max(0, 1 - remainingMs(state, now) / state.totalMs));
}

/**
 * −15 or +15 on the running rest. −15 never goes below zero: it ends the rest. The remaining time
 * stays below 100 minutes. A rest that is already over is not changed.
 */
export function adjustRest(state: RestState, deltaS: number, now: number): RestState {
  if (isOver(state, now)) return state;
  const left = Math.min(MAX_REMAINING_MS, Math.max(0, remainingMs(state, now) + deltaS * 1000));
  const endAt = now + left;
  return { ...state, endAt, totalMs: Math.max(0, state.totalMs + (endAt - state.endAt)) };
}

/** Skip ends the rest now; the bar goes away at once. */
export function skipRest(state: RestState, now: number): RestState {
  return { ...state, endAt: Math.min(state.endAt, now), dismissed: true };
}

/** "01:12" for the bar; minutes may go up to 99. */
export function formatRest(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** "1:30" for the chip and the sheet. */
export function formatRestChip(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** Label of a set in its exercise: "warm-up" or "set n" (n counts working sets only, as on screen). */
export function setLabelIn(tree: WorkoutTree, setId: string): { exerciseName: string; label: string } | null {
  for (const block of tree.exercises) {
    let working = 0;
    for (const s of block.sets) {
      if (s.set_type !== 'warm_up') working++;
      if (s.id === setId) {
        return { exerciseName: block.exercise.name, label: s.set_type === 'warm_up' ? 'warm-up' : `set ${working}` };
      }
    }
  }
  return null;
}

export interface NextSet {
  setId: string;
  exerciseName: string;
  label: string;
  weight_kg: number | null;
  reps: number | null;
}

/**
 * The set to do next: the first set not done in the same exercise as `afterSetId`, else the first
 * set not done in the exercises after it, else the first set not done anywhere. Null when all are done.
 */
export function nextOpenSet(tree: WorkoutTree, afterSetId: string): NextSet | null {
  const start = Math.max(
    0,
    tree.exercises.findIndex((b) => b.sets.some((s) => s.id === afterSetId)),
  );
  const order = [...tree.exercises.slice(start), ...tree.exercises.slice(0, start)];
  for (const block of order) {
    const open = block.sets.find((s) => !s.done);
    if (open) {
      const where = setLabelIn(tree, open.id)!;
      return { setId: open.id, exerciseName: where.exerciseName, label: where.label, weight_kg: open.weight_kg, reps: open.reps };
    }
  }
  return null;
}

// ---------- store ----------

const REST_STATE_KEY = 'rest_state';
const SOUND_KEY = 'rest_sound';
const VIBRATE_KEY = 'rest_vibrate';
/** Synced like the switches (D35). */
export const WARM_UP_KEY = 'rest_warmup_s';

export async function setExerciseRest(store: Store, exerciseId: string, seconds: number | null): Promise<void> {
  await store.update('exercise', exerciseId, { rest_s: seconds === null ? null : clampRestSeconds(seconds) });
}

export interface RestSwitches {
  sound: boolean;
  vibrate: boolean;
}

export async function getRestSwitches(store: Store): Promise<RestSwitches> {
  return {
    sound: (await store.getSetting(SOUND_KEY)) !== '0',
    vibrate: (await store.getSetting(VIBRATE_KEY)) !== '0',
  };
}

export async function setRestSwitch(store: Store, which: keyof RestSwitches, on: boolean): Promise<void> {
  await store.setSetting(which === 'sound' ? SOUND_KEY : VIBRATE_KEY, on ? '1' : '0');
}

/** The warm-up rest in seconds: the stored value within 0:15..5:00 in 15 s steps, else 1:00. */
export async function getWarmUpRest(store: Store): Promise<number> {
  const n = Number(await store.getSetting(WARM_UP_KEY));
  return Number.isFinite(n) && n > 0 ? clampRestSeconds(n) : DEFAULT_WARM_UP_REST_S;
}

export async function setWarmUpRest(store: Store, seconds: number): Promise<void> {
  await store.setSetting(WARM_UP_KEY, String(clampRestSeconds(seconds)));
}

export async function loadRestState(store: Store): Promise<RestState | null> {
  const raw = await store.getSetting(REST_STATE_KEY);
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as RestState;
    return typeof s.endAt === 'number' && typeof s.workoutId === 'string' ? s : null;
  } catch {
    return null;
  }
}

export async function saveRestState(store: Store, state: RestState | null): Promise<void> {
  await store.setSetting(REST_STATE_KEY, state ? JSON.stringify(state) : null);
}
