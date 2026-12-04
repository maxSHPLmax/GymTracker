import { effective, formatCardioTime, formatKm, formatSpeed } from '@/cardio/cardio';

/**
 * U4 calculations (pure, no store): estimated 1RM, volume, best weight, best reps and best time
 * per session and per exercise, and the "New best" rule. Only done working sets count: warm-ups
 * and sets not done are ignored everywhere (D22, U1 rules).
 */
export interface StatSet {
  weight_kg: number | null;
  reps: number | null;
  duration_s: number | null;
  /** U9 cardio, as typed. */
  distance_m?: number | null;
  speed_kmh?: number | null;
  level?: number | null;
  done: number;
  set_type: string;
}

/** One exercise in one finished visit. */
export interface Session<S extends StatSet = StatSet> {
  workoutId: string;
  startedAt: string;
  sets: S[];
}

/**
 * How an exercise is measured, from its whole history:
 * weight (some set with positive kg), assisted (only negative kg, D22), bodyweight (reps only),
 * time (exercise kind 'time', or only durations logged), cardio (exercise kind 'cardio', U9).
 */
export type ExerciseMode = 'weight' | 'assisted' | 'bodyweight' | 'time' | 'cardio';

export function isWorkingSet(s: StatSet): boolean {
  return !!s.done && s.set_type !== 'warm_up';
}

/** Epley: kg × (1 + reps / 30). Null for warm-ups, undone sets, 0 reps and weights of 0 or less. */
export function setOneRm(s: StatSet): number | null {
  if (!isWorkingSet(s) || !s.reps || s.reps <= 0) return null;
  const kg = s.weight_kg;
  if (kg === null || kg === undefined || kg <= 0) return null;
  return kg * (1 + s.reps / 30);
}

/** Same rule as U1: kg × reps for done working sets with positive kg. */
export function setVolumeKg(s: StatSet): number {
  if (!isWorkingSet(s) || !s.reps || s.reps <= 0) return 0;
  return s.weight_kg !== null && s.weight_kg > 0 ? s.weight_kg * s.reps : 0;
}

function maxOf(values: (number | null)[]): number | null {
  let best: number | null = null;
  for (const v of values) if (v !== null && (best === null || v > best)) best = v;
  return best;
}

export interface SessionStats {
  /** Best estimated 1RM of the session's sets. */
  oneRm: number | null;
  /** The set with that 1RM. */
  bestSet: StatSet | null;
  volume: number;
  /** Heaviest done working set; for assisted sets the least assistance (-10 beats -20). */
  bestWeight: number | null;
  /** Most reps in a done working set with no weight (body weight) or, in assisted mode, any set. */
  bestReps: number | null;
  bestDuration: number | null;
  /** U9 cardio: the session's total distance in metres (typed or calculated), total time, best speed. */
  distance: number | null;
  totalTime: number | null;
  bestSpeed: number | null;
}

function sumOf(values: (number | null)[]): number | null {
  const real = values.filter((v): v is number => v !== null && v > 0);
  return real.length ? real.reduce((a, b) => a + b, 0) : null;
}

export function sessionStats(sets: StatSet[], mode: ExerciseMode = 'weight'): SessionStats {
  const working = sets.filter(isWorkingSet);
  let oneRm: number | null = null;
  let bestSet: StatSet | null = null;
  for (const s of working) {
    const rm = setOneRm(s);
    if (rm !== null && (oneRm === null || rm > oneRm)) {
      oneRm = rm;
      bestSet = s;
    }
  }
  const repsSets = mode === 'bodyweight' ? working.filter((s) => s.weight_kg === null) : working;
  const cardio = working.map((s) =>
    effective({ duration_s: s.duration_s ?? null, distance_m: s.distance_m ?? null, speed_kmh: s.speed_kmh ?? null }),
  );
  return {
    oneRm,
    bestSet,
    volume: working.reduce((sum, s) => sum + setVolumeKg(s), 0),
    bestWeight: maxOf(working.map((s) => (s.weight_kg === null || s.weight_kg === undefined ? null : s.weight_kg))),
    bestReps: maxOf(repsSets.map((s) => (s.reps && s.reps > 0 ? s.reps : null))),
    bestDuration: maxOf(working.map((s) => (s.duration_s && s.duration_s > 0 ? s.duration_s : null))),
    distance: sumOf(cardio.map((c) => c.distance_m)),
    totalTime: sumOf(cardio.map((c) => c.duration_s)),
    bestSpeed: maxOf(cardio.map((c) => (c.speed_kmh && c.speed_kmh > 0 ? c.speed_kmh : null))),
  };
}

export function exerciseMode(sessions: Session[], kind?: string | null): ExerciseMode {
  const working = sessions.flatMap((x) => x.sets).filter(isWorkingSet);
  const hasReps = working.some((s) => (s.reps ?? 0) > 0);
  const hasDuration = working.some((s) => (s.duration_s ?? 0) > 0);
  if (kind === 'cardio') return 'cardio';
  if (kind === 'time' || (hasDuration && !hasReps)) return 'time';
  if (working.some((s) => (s.weight_kg ?? 0) > 0)) return 'weight';
  if (working.some((s) => (s.weight_kg ?? 0) < 0)) return 'assisted';
  return 'bodyweight';
}

export interface ExerciseSummary {
  mode: ExerciseMode;
  sessions: number;
  oneRm: number | null;
  bestSet: StatSet | null;
  bestWeight: number | null;
  bestReps: number | null;
  bestDuration: number | null;
  /** U9 cardio: best session distance (m), longest session time (s), best speed (km/h). */
  bestDistance: number | null;
  longestTime: number | null;
  bestSpeed: number | null;
  /** Newest session start. */
  lastAt: string | null;
}

export function exerciseSummary(sessions: Session[], kind?: string | null): ExerciseSummary {
  const mode = exerciseMode(sessions, kind);
  const all = sessionStats(
    sessions.flatMap((x) => x.sets),
    mode,
  );
  const counted = sessions.filter((x) => x.sets.some(isWorkingSet));
  const per = counted.map((x) => sessionStats(x.sets, mode));
  return {
    mode,
    sessions: counted.length,
    oneRm: all.oneRm,
    bestSet: all.bestSet,
    bestWeight: all.bestWeight,
    bestReps: all.bestReps,
    bestDuration: all.bestDuration,
    bestDistance: maxOf(per.map((p) => p.distance)),
    longestTime: maxOf(per.map((p) => p.totalTime)),
    bestSpeed: all.bestSpeed,
    lastAt: counted.reduce<string | null>((last, x) => (last === null || x.startedAt > last ? x.startedAt : last), null),
  };
}

export type Metric = 'oneRm' | 'volume' | 'bestWeight' | 'bestReps' | 'bestDuration' | 'distance' | 'totalTime' | 'bestSpeed';

export const METRIC_LABELS: Record<Metric, string> = {
  oneRm: 'Est. 1RM',
  volume: 'Volume',
  bestWeight: 'Best weight',
  bestReps: 'Best reps',
  bestDuration: 'Best time',
  distance: 'Distance',
  totalTime: 'Time',
  bestSpeed: 'Speed',
};

/** Chart views per mode: body weight has no 1RM or volume view (brief U4, rule 4). */
export function metricsFor(mode: ExerciseMode): Metric[] {
  switch (mode) {
    case 'weight':
      return ['oneRm', 'volume', 'bestWeight'];
    case 'assisted':
      return ['bestWeight', 'bestReps'];
    case 'bodyweight':
      return ['bestReps'];
    case 'time':
      return ['bestDuration'];
    case 'cardio':
      return ['distance', 'totalTime', 'bestSpeed'];
  }
}

export interface Point {
  t: number;
  v: number;
}

/** One point per session that has a value for the metric, oldest first. */
export function seriesOf(sessions: Session[], metric: Metric, mode: ExerciseMode): Point[] {
  const out: Point[] = [];
  for (const x of [...sessions].sort((a, b) => a.startedAt.localeCompare(b.startedAt))) {
    const st = sessionStats(x.sets, mode);
    const v = metric === 'volume' ? (st.volume > 0 ? st.volume : null) : st[metric];
    if (v !== null) out.push({ t: Date.parse(x.startedAt), v });
  }
  return out;
}

export type Range = '1m' | '3m' | '1y' | 'all';
export const RANGES: { key: Range; label: string }[] = [
  { key: '1m', label: '1 month' },
  { key: '3m', label: '3 months' },
  { key: '1y', label: '1 year' },
  { key: 'all', label: 'All' },
];

/** Start of a range counted back from `now`; null for All. */
export function rangeStart(range: Range, now: Date): number | null {
  if (range === 'all') return null;
  const d = new Date(now);
  if (range === '1m') d.setMonth(d.getMonth() - 1);
  else if (range === '3m') d.setMonth(d.getMonth() - 3);
  else d.setFullYear(d.getFullYear() - 1);
  return d.getTime();
}

export function inRange(points: Point[], range: Range, now: Date): Point[] {
  const from = rangeStart(range, now);
  return from === null ? points : points.filter((p) => p.t >= from);
}

/**
 * "New best" (D28): visits where some exercise beat the best estimated 1RM of all earlier visits.
 * The first time an exercise has a 1RM does not count. Input: one entry per exercise per visit.
 * Returns workout id → ids of the exercises with a new best.
 */
export function newBests(entries: { workoutId: string; exerciseId: string; startedAt: string; oneRm: number | null }[]): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  const best = new Map<string, number>();
  const sorted = [...entries].sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  // Visits at the same moment compare with earlier ones only.
  let i = 0;
  while (i < sorted.length) {
    let j = i;
    while (j < sorted.length && sorted[j].startedAt === sorted[i].startedAt) j++;
    const group = sorted.slice(i, j);
    for (const e of group) {
      if (e.oneRm === null) continue;
      const before = best.get(e.exerciseId);
      if (before !== undefined && e.oneRm > before + 1e-9) {
        if (!out.has(e.workoutId)) out.set(e.workoutId, new Set());
        out.get(e.workoutId)!.add(e.exerciseId);
      }
    }
    for (const e of group) {
      if (e.oneRm === null) continue;
      const before = best.get(e.exerciseId);
      if (before === undefined || e.oneRm > before) best.set(e.exerciseId, e.oneRm);
    }
    i = j;
  }
  return out;
}

// ---------- text ----------

/** "91.8". */
export function formatOneRm(kg: number): string {
  return (Math.round(kg * 10) / 10).toFixed(1);
}

/** "72.5", "-15", "80". */
export function formatKg(kg: number): string {
  return String(Math.round(kg * 100) / 100);
}

/** "1:15". */
export function formatSeconds(s: number): string {
  const total = Math.max(0, Math.round(s));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** "72.5 × 8", "BW × 10", "-20 × 8", "1:15". */
export function formatSet(s: StatSet): string {
  if ((s.reps === null || s.reps === undefined) && s.duration_s) return formatSeconds(s.duration_s);
  const kg = s.weight_kg === null || s.weight_kg === undefined ? 'BW' : formatKg(s.weight_kg);
  return `${kg} × ${s.reps ?? '—'}`;
}

export function formatMetric(metric: Metric, v: number): string {
  switch (metric) {
    case 'oneRm':
      return `${formatOneRm(v)} kg`;
    case 'volume':
      return `${Math.round(v).toLocaleString('en-GB')} kg`;
    case 'bestWeight':
      return `${formatKg(v)} kg`;
    case 'bestReps':
      return `${v} reps`;
    case 'bestDuration':
      return formatSeconds(v);
    case 'distance':
      return `${formatKm(v)} km`;
    case 'totalTime':
      return formatCardioTime(v);
    case 'bestSpeed':
      return `${formatSpeed(v)} km/h`;
  }
}
