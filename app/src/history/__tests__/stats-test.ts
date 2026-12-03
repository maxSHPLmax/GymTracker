import { dateLabels, valueScale } from '../chart';
import { axisLabel } from '../exercise-progress-view';
import { headline } from '../progress-view';
import {
  exerciseMode,
  exerciseSummary,
  formatOneRm,
  formatSet,
  inRange,
  metricsFor,
  newBests,
  seriesOf,
  sessionStats,
  setOneRm,
  type Session,
  type StatSet,
} from '../stats';

function set(kg: number | null, reps: number | null, extra: Partial<StatSet> = {}): StatSet {
  return { weight_kg: kg, reps, duration_s: null, done: 1, set_type: 'normal', ...extra };
}

function session(day: string, sets: StatSet[], id = day): Session {
  return { workoutId: id, startedAt: new Date(`${day}T18:00:00`).toISOString(), sets };
}

describe('estimated 1RM, volume and best weight', () => {
  test('Bench press of the mock: best set 72.5 × 8, Est. 1RM 91.8, heaviest 80', () => {
    const sets = [
      set(40, 10, { set_type: 'warm_up' }),
      set(72.5, 8),
      set(72.5, 7),
      set(80, 3),
      set(100, 5, { done: 0 }),
    ];
    const st = sessionStats(sets);
    expect(formatOneRm(st.oneRm!)).toBe('91.8');
    expect(formatSet(st.bestSet!)).toBe('72.5 × 8');
    expect(st.bestWeight).toBe(80);
    expect(st.volume).toBe(72.5 * 8 + 72.5 * 7 + 80 * 3);
  });

  test('warm-ups, undone sets, 0 reps and weights of 0 or less have no 1RM', () => {
    expect(setOneRm(set(100, 5, { set_type: 'warm_up' }))).toBeNull();
    expect(setOneRm(set(100, 5, { done: 0 }))).toBeNull();
    expect(setOneRm(set(100, 0))).toBeNull();
    expect(setOneRm(set(0, 8))).toBeNull();
    expect(setOneRm(set(-20, 8))).toBeNull();
    expect(setOneRm(set(null, 8))).toBeNull();
    expect(setOneRm(set(100, 1))!).toBeCloseTo(103.33, 2);
  });

  test('assisted: the least assistance is the best weight (-15 beats -20)', () => {
    const sessions = [session('2026-11-20', [set(-20, 8)]), session('2026-11-27', [set(-15, 8)])];
    const s = exerciseSummary(sessions);
    expect(s.mode).toBe('assisted');
    expect(s.bestWeight).toBe(-15);
    expect(s.oneRm).toBeNull();
    expect(metricsFor('assisted')).toEqual(['bestWeight', 'bestReps']);
    expect(seriesOf(sessions, 'bestWeight', 'assisted').map((p) => p.v)).toEqual([-20, -15]);
    expect(headline(s)).toEqual({ value: '-15', caption: 'Best kg (assist)' });
  });

  test('body weight counts reps only: no 1RM and no volume view', () => {
    const s = exerciseSummary([session('2026-11-20', [set(null, 8), set(null, 10)])]);
    expect(s.mode).toBe('bodyweight');
    expect(s.bestReps).toBe(10);
    expect(metricsFor('bodyweight')).toEqual(['bestReps']);
    expect(headline(s)).toEqual({ value: '10', caption: 'Best reps (BW)' });
  });

  test('time exercises show the best time', () => {
    const sets = [set(null, null, { duration_s: 60 }), set(null, null, { duration_s: 75 })];
    const s = exerciseSummary([session('2026-11-20', sets)], 'time');
    expect(s.mode).toBe('time');
    expect(headline(s)).toEqual({ value: '1:15', caption: 'Best time' });
    expect(exerciseMode([session('2026-11-20', sets)])).toBe('time');
  });

  test('an exercise with nothing done has no numbers', () => {
    const s = exerciseSummary([session('2026-11-20', [set(80, 5, { done: 0 })])]);
    expect(s.sessions).toBe(0);
    expect(s.oneRm).toBeNull();
    expect(headline(s).value).toBe('—');
  });
});

describe('New best', () => {
  test('a higher 1RM than every earlier visit; the first time and an equal value do not count', () => {
    const e = (workoutId: string, startedAt: string, exerciseId: string, oneRm: number | null) => ({ workoutId, startedAt, exerciseId, oneRm });
    const out = newBests([
      e('w1', '2026-11-02', 'bench', 88),
      e('w2', '2026-11-09', 'bench', 88),
      e('w2', '2026-11-09', 'squat', 120),
      e('w3', '2026-11-16', 'bench', 91.8),
      e('w3', '2026-11-16', 'squat', null),
      e('w4', '2026-11-23', 'squat', 126.7),
    ]);
    expect([...out.keys()].sort()).toEqual(['w3', 'w4']);
    expect([...out.get('w3')!]).toEqual(['bench']);
  });
});

describe('chart data', () => {
  const now = new Date(2026, 11, 3);
  const sessions = [
    session('2026-06-01', [set(60, 8)]),
    session('2026-09-28', [set(65, 8)]),
    session('2026-11-30', [set(72.5, 8)]),
  ];

  test('ranges cut the points; All keeps them', () => {
    const points = seriesOf(sessions, 'oneRm', 'weight');
    expect(inRange(points, '1m', now)).toHaveLength(1);
    expect(inRange(points, '3m', now)).toHaveLength(2);
    expect(inRange(points, '1y', now)).toHaveLength(3);
    expect(inRange(points, 'all', now)).toHaveLength(3);
  });

  test('scales and labels come from the data; one point does not break', () => {
    const flat = valueScale([90]);
    expect(flat.max).toBeGreaterThan(90);
    expect(flat.min).toBeLessThan(90);
    const scale = valueScale([84, 91.8]);
    expect(scale.ticks[0]).toBeGreaterThan(91.8);
    expect(scale.ticks[2]).toBeLessThan(84);
    expect(dateLabels([{ t: Date.parse('2026-11-30T18:00:00'), v: 1 }])).toEqual([{ t: Date.parse('2026-11-30T18:00:00'), label: '30 Nov' }]);
    const months = dateLabels(seriesOf(sessions, 'oneRm', 'weight')).map((d) => d.label);
    expect(months[0]).toBe('Jun');
    expect(months[months.length - 1]).toBe('Nov');
    expect(axisLabel('volume', 6120)).toBe('6.1k');
    expect(axisLabel('oneRm', 91.83)).toBe('91.8');
  });
});
