/**
 * U4 store reads: visits of a month, the "New best" visits, one visit's details, the trained
 * exercises and the sessions of one exercise. Only finished visits that are not deleted count;
 * deleted sets and exercises are left out everywhere.
 */
import type { Store } from '@/store/store';
import { summarize, type Exercise, type VisitSummary, type Workout, type WorkoutSet } from '@/workout/workouts';

import { exerciseSummary, newBests, sessionStats, type ExerciseSummary, type Session } from './stats';

const FINISHED = 'w.ended_at IS NOT NULL AND w.deleted_at IS NULL';

interface SetRow extends WorkoutSet {
  workout_id: string;
  exercise_id: string;
  started_at: string;
}

/** Every live set of every finished visit, oldest visit first. Optionally for one exercise. */
function finishedSets(store: Store, exerciseId?: string): Promise<SetRow[]> {
  return store.select<SetRow>(
    `SELECT s.*, we.workout_id, we.exercise_id, w.started_at
     FROM "set" s
     JOIN workout_exercise we ON we.id = s.workout_exercise_id
     JOIN workout w ON w.id = we.workout_id
     WHERE ${FINISHED} AND we.deleted_at IS NULL AND s.deleted_at IS NULL
       ${exerciseId ? 'AND we.exercise_id = ?' : ''}
     ORDER BY w.started_at, we.position, s.position, s.created_at`,
    exerciseId ? [exerciseId] : [],
  );
}

/** Groups set rows into sessions per exercise: one session per exercise per visit. */
function sessionsByExercise(rows: SetRow[]): Map<string, Session<SetRow>[]> {
  const out = new Map<string, Session<SetRow>[]>();
  const index = new Map<string, Session<SetRow>>();
  for (const r of rows) {
    const key = `${r.exercise_id}|${r.workout_id}`;
    let session = index.get(key);
    if (!session) {
      session = { workoutId: r.workout_id, startedAt: r.started_at, sets: [] };
      index.set(key, session);
      if (!out.has(r.exercise_id)) out.set(r.exercise_id, []);
      out.get(r.exercise_id)!.push(session);
    }
    session.sets.push(r);
  }
  return out;
}

/** Workout id → exercise ids with a new best estimated 1RM in that visit (D28). */
export async function newBestMap(store: Store): Promise<Map<string, Set<string>>> {
  const entries = [];
  for (const [exerciseId, sessions] of sessionsByExercise(await finishedSets(store))) {
    for (const x of sessions) entries.push({ workoutId: x.workoutId, exerciseId, startedAt: x.startedAt, oneRm: sessionStats(x.sets).oneRm });
  }
  return newBests(entries);
}

export interface MonthVisit extends VisitSummary {
  newBest: boolean;
}

export interface MonthHistory {
  year: number;
  /** 0 to 11. */
  month: number;
  /** Newest first. */
  visits: MonthVisit[];
  /** Day of the month → visit ids that started that day, newest first. */
  days: Map<number, string[]>;
}

/** Finished visits that started in the given local month. */
export async function monthHistory(store: Store, year: number, month: number): Promise<MonthHistory> {
  const start = new Date(year, month, 1);
  const end = new Date(year, month + 1, 1);
  const rows = await store.select<Workout>(
    `SELECT * FROM workout w WHERE ${FINISHED} AND started_at >= ? AND started_at < ? ORDER BY started_at DESC`,
    [start.toISOString(), end.toISOString()],
  );
  const bests = rows.length ? await newBestMap(store) : new Map<string, Set<string>>();
  const visits: MonthVisit[] = [];
  const days = new Map<number, string[]>();
  for (const w of rows) {
    visits.push({ ...(await summarize(store, w)), newBest: bests.has(w.id) });
    const day = new Date(w.started_at).getDate();
    if (!days.has(day)) days.set(day, []);
    days.get(day)!.push(w.id);
  }
  return { year, month, visits, days };
}

export interface TrainedExercise {
  exercise: Exercise;
  summary: ExerciseSummary;
}

/** Exercises with at least one done working set in a finished visit, newest trained first. */
export async function trainedExercises(store: Store, search = ''): Promise<TrainedExercise[]> {
  const grouped = sessionsByExercise(await finishedSets(store));
  const text = search.trim().toLowerCase();
  const out: TrainedExercise[] = [];
  for (const [exerciseId, sessions] of grouped) {
    const exercise = await store.get<Exercise>('exercise', exerciseId, true);
    if (!exercise || (text && !exercise.name.toLowerCase().includes(text))) continue;
    const summary = exerciseSummary(sessions, exercise.kind);
    if (summary.sessions === 0) continue;
    out.push({ exercise, summary });
  }
  return out.sort((a, b) => (b.summary.lastAt ?? '').localeCompare(a.summary.lastAt ?? '') || a.exercise.name.localeCompare(b.exercise.name));
}

export interface ExerciseHistory {
  exercise: Exercise;
  summary: ExerciseSummary;
  /** Sessions with at least one done working set, oldest first. */
  sessions: Session<SetRow>[];
}

export async function exerciseHistory(store: Store, exerciseId: string): Promise<ExerciseHistory | null> {
  const exercise = await store.get<Exercise>('exercise', exerciseId, true);
  if (!exercise) return null;
  const all = sessionsByExercise(await finishedSets(store, exerciseId)).get(exerciseId) ?? [];
  const sessions = all.filter((x) => x.sets.some((s) => s.done && s.set_type !== 'warm_up'));
  return { exercise, summary: exerciseSummary(sessions, exercise.kind), sessions };
}
