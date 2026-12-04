/**
 * U3 exercise library over the local store: list and search, create and edit own exercises, hide
 * built-in ones, remove own ones (soft delete), the "Recent" list and the picker's selection.
 * Rules (brief U3, D32): names are unique among exercises that are not removed (case ignored);
 * built-in exercises change only their rest time and are hidden instead of removed, so old visits
 * stay whole. No UI code here.
 */
import { CARDIO_EQUIPMENT, CARDIO_EQUIPMENT_LABELS } from '@/cardio/cardio';
import type { Store } from '@/store/store';
import { previousSets, type Exercise, type WorkoutSet } from '@/workout/workouts';

/** U9 (D37) adds Cardio. */
export const MUSCLE_GROUPS = ['Chest', 'Back', 'Legs', 'Shoulders', 'Arms', 'Core', 'Cardio'] as const;
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

/** Filter chips of the Exercises tab and the picker. "Mine" means own exercises. */
export const GROUP_FILTERS = ['All', ...MUSCLE_GROUPS, 'Mine'] as const;
export type GroupFilter = (typeof GROUP_FILTERS)[number];

export const EQUIPMENT = ['barbell', 'dumbbell', 'machine', 'cable', 'body_weight', 'other'] as const;
export type Equipment = (typeof EQUIPMENT)[number];

const EQUIPMENT_LABELS: Record<string, string> = {
  barbell: 'barbell',
  dumbbell: 'dumbbell',
  machine: 'machine',
  cable: 'cable',
  body_weight: 'body weight',
  other: 'other',
  ...CARDIO_EQUIPMENT_LABELS,
};

export const KINDS = ['weight_reps', 'reps', 'time', 'cardio'] as const;
export type ExerciseKind = (typeof KINDS)[number];

const KIND_LABELS: Record<ExerciseKind, string> = {
  weight_reps: 'Weight × reps',
  reps: 'Reps only',
  time: 'Time',
  cardio: 'Cardio',
};

/** The equipment the form offers: the cardio list for cardio exercises (U9), else the strength list. */
export function equipmentOptions(kind: ExerciseKind): readonly string[] {
  return kind === 'cardio' ? CARDIO_EQUIPMENT : EQUIPMENT;
}

export function equipmentLabel(value: string | null | undefined): string | null {
  return value && value in EQUIPMENT_LABELS ? EQUIPMENT_LABELS[value] : (value ?? null);
}

export function kindLabel(kind: string): string {
  return KIND_LABELS[kind as ExerciseKind] ?? KIND_LABELS.weight_reps;
}

/** The kind as the set rows use it; anything unknown counts as weight and reps. */
export function kindOf(exercise: Pick<Exercise, 'kind'>): ExerciseKind {
  return (KINDS as readonly string[]).includes(exercise.kind) ? (exercise.kind as ExerciseKind) : 'weight_reps';
}

export interface LibraryExercise extends Exercise {
  hidden_at: string | null;
}

export class ExerciseNameError extends Error {}

const LIVE = 'deleted_at IS NULL';

function likePattern(text: string): string {
  return `%${text.trim().replace(/[\\%_]/g, (c) => '\\' + c)}%`;
}

export interface LibraryQuery {
  text?: string;
  group?: GroupFilter;
  /** The Exercises tab shows hidden exercises (dimmed); the picker leaves them out. */
  includeHidden?: boolean;
}

/** Exercises A to Z (case ignored) matching the search text and the group chip. */
export function listExercises(store: Store, query: LibraryQuery = {}): Promise<LibraryExercise[]> {
  const where = [LIVE];
  const params: string[] = [];
  if (query.text?.trim()) {
    where.push(`name LIKE ? ESCAPE '\\'`);
    params.push(likePattern(query.text));
  }
  if (query.group === 'Mine') where.push('is_custom = 1');
  else if (query.group && query.group !== 'All') {
    where.push('muscle_group = ?');
    params.push(query.group);
  }
  if (!query.includeHidden) where.push('hidden_at IS NULL');
  return store.select<LibraryExercise>(
    `SELECT * FROM exercise WHERE ${where.join(' AND ')} ORDER BY name COLLATE NOCASE, id`,
    params,
  );
}

/**
 * Exercises of the latest visits, newest first, each once ("Recent" in the picker). Hidden and
 * removed exercises are left out; so is the visit being edited, if given.
 */
export async function recentExercises(store: Store, limit = 5, excludeWorkoutId?: string): Promise<LibraryExercise[]> {
  return store.select<LibraryExercise>(
    `SELECT e.* FROM exercise e
     JOIN (
       SELECT we.exercise_id AS id, MAX(w.started_at) AS last
       FROM workout_exercise we JOIN workout w ON w.id = we.workout_id
       WHERE we.deleted_at IS NULL AND w.deleted_at IS NULL AND w.id <> ?
       GROUP BY we.exercise_id
     ) r ON r.id = e.id
     WHERE e.deleted_at IS NULL AND e.hidden_at IS NULL
     ORDER BY r.last DESC, e.name COLLATE NOCASE
     LIMIT ?`,
    [excludeWorkoutId ?? '', limit],
  );
}

export function getExercise(store: Store, id: string): Promise<LibraryExercise | null> {
  return store.get<LibraryExercise>('exercise', id, true);
}

/** Throws ExerciseNameError when the name is empty or another exercise already has it. */
export async function checkName(store: Store, name: string, exceptId?: string): Promise<string> {
  const clean = name.trim().replace(/\s+/g, ' ');
  if (!clean) throw new ExerciseNameError('An exercise needs a name.');
  const other = await store.selectOne<{ name: string }>(
    `SELECT name FROM exercise WHERE ${LIVE} AND lower(name) = lower(?) AND id <> ?`,
    [clean, exceptId ?? ''],
  );
  if (other) throw new ExerciseNameError(`“${other.name}” already exists. Choose another name.`);
  return clean;
}

export interface ExerciseInput {
  name: string;
  muscle_group: string | null;
  equipment: string | null;
  kind: ExerciseKind;
  rest_s?: number | null;
}

export async function createOwnExercise(store: Store, input: ExerciseInput): Promise<LibraryExercise> {
  const name = await checkName(store, input.name);
  return store.insert<LibraryExercise>('exercise', {
    name,
    muscle_group: input.muscle_group,
    equipment: input.equipment,
    kind: input.kind,
    is_custom: 1,
    rest_s: input.rest_s ?? null,
  });
}

/**
 * Edits an own exercise. Old visits point at the same row, so a new name shows there too. Built-in
 * exercises are refused here: they change only their rest time (rest sheet) and hidden state.
 */
export async function updateOwnExercise(store: Store, id: string, input: ExerciseInput): Promise<void> {
  const current = await store.get<LibraryExercise>('exercise', id);
  if (!current) throw new Error('This exercise was removed.');
  if (!current.is_custom) throw new Error('Built-in exercises change only their rest time.');
  const name = await checkName(store, input.name, id);
  const values: Record<string, string | number | null> = {
    name,
    muscle_group: input.muscle_group,
    equipment: input.equipment,
    kind: input.kind,
  };
  if (input.rest_s !== undefined) values.rest_s = input.rest_s;
  await store.update('exercise', id, values);
}

/** Built-in exercises only: hidden ones leave the picker but stay in old visits and Progress. */
export async function setHidden(store: Store, id: string, hidden: boolean): Promise<void> {
  const current = await store.get<LibraryExercise>('exercise', id);
  if (!current) return;
  if (current.is_custom) throw new Error('Own exercises are removed, not hidden.');
  await store.update('exercise', id, { hidden_at: hidden ? store.now().toISOString() : null });
}

/**
 * Own exercises only: a soft delete. Old visits keep their sets and still show the name (they
 * read removed exercises too). Plans that use it drop it, because a plan is for the future.
 */
export async function removeOwnExercise(store: Store, id: string): Promise<void> {
  const current = await store.get<LibraryExercise>('exercise', id);
  if (!current) return;
  if (!current.is_custom) throw new Error('Built-in exercises can only be hidden.');
  await store.transaction(async () => {
    const planned = await store.select<{ id: string }>(
      `SELECT id FROM plan_exercise WHERE exercise_id = ? AND ${LIVE}`,
      [id],
    );
    for (const p of planned) {
      const sets = await store.select<{ id: string }>(`SELECT id FROM plan_set WHERE plan_exercise_id = ? AND ${LIVE}`, [p.id]);
      for (const s of sets) await store.softDelete('plan_set', s.id);
      await store.softDelete('plan_exercise', p.id);
    }
    await store.softDelete('exercise', id);
  });
}

export interface LastResult {
  date: string;
  sets: WorkoutSet[];
}

/** Working sets of the last finished visit with this exercise, for the exercise page. */
export async function lastResult(store: Store, exerciseId: string): Promise<LastResult | null> {
  const sets = (await previousSets(store, exerciseId)).filter((s) => s.set_type !== 'warm_up');
  if (!sets.length) return null;
  const row = await store.selectOne<{ started_at: string }>(
    `SELECT w.started_at FROM workout w JOIN workout_exercise we ON we.workout_id = w.id WHERE we.id = ?`,
    [sets[0].workout_exercise_id],
  );
  return row ? { date: row.started_at, sets } : null;
}

/** Picker selection: tapping adds at the end or takes out, so the order is the order picked. */
export function toggleSelection(selected: readonly string[], id: string): string[] {
  return selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id];
}

/** Adds the picked exercises one after another, in the order picked. */
export async function addInOrder(ids: readonly string[], add: (exerciseId: string) => Promise<unknown>): Promise<void> {
  for (const id of ids) await add(id);
}

/** "BS" for "Back squat", "P" for "Plank": the badge in the picker. */
export function initials(name: string): string {
  const words = name.split(/[\s-]+/).filter(Boolean);
  return words
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
}

/** "Back · barbell · rest 3:00", or with "time" / "reps only" for those kinds. */
export function exerciseMeta(e: Pick<LibraryExercise, 'muscle_group' | 'equipment' | 'kind' | 'is_custom'>): string {
  const parts: string[] = [];
  if (e.muscle_group) parts.push(e.muscle_group);
  const eq = equipmentLabel(e.equipment);
  if (eq) parts.push(eq);
  const kind = kindOf(e);
  if (kind === 'time') parts.push('time');
  if (kind === 'reps') parts.push('reps only');
  if (kind === 'cardio' && e.muscle_group !== 'Cardio') parts.push('cardio');
  if (!parts.length && e.is_custom) parts.push('own exercise');
  return parts.join(' · ');
}
