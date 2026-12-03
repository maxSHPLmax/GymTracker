/** Text formats for the workout screens. Weights are kg only in U1 (D6). */
import type { PreviousValue } from './workouts';

/** "72.5", "-20", "BW" for an empty weight (body weight, D22). */
export function formatWeight(kg: number | null): string {
  if (kg === null || kg === undefined) return 'BW';
  return String(Math.round(kg * 100) / 100);
}

/**
 * "70 × 8", "BW × 9", "-20 × 8"; "12" for reps-only and "1:15" for timed exercises (U3); "—" when
 * there was no matching set.
 */
export function formatPrevious(p: PreviousValue | null, kind: string = 'weight_reps'): string {
  if (!p) return '—';
  if (kind === 'time') return p.duration_s ? formatMinSec(p.duration_s) : '—';
  if (kind === 'reps') return p.reps === null ? '—' : String(p.reps);
  if (p.weight_kg === null && p.reps === null) return '—';
  return `${formatWeight(p.weight_kg)} × ${p.reps ?? '—'}`;
}

/** "1:15" for 75 s (U3 duration field). */
export function formatMinSec(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/**
 * Parses the duration field (U3): "1:15" (minutes and seconds) or plain seconds "75". Returns
 * null for empty text and undefined while the text is not a duration yet ("1:", "1:7").
 */
export function parseDuration(text: string): number | null | undefined {
  const t = text.trim().replace('.', ':');
  if (t === '') return null;
  const ms = /^(\d{1,3}):(\d{2})$/.exec(t);
  if (ms) {
    const sec = Number(ms[2]);
    return sec < 60 ? Number(ms[1]) * 60 + sec : undefined;
  }
  if (/^\d{1,5}$/.test(t)) return Number(t);
  return undefined;
}

/** Running timer: "00:34:12". */
export function formatClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return [h, m, s].map((n) => String(n).padStart(2, '0')).join(':');
}

/** Duration of a visit: "58 min", "1h 02". */
export function formatDuration(ms: number): string {
  const minutes = Math.round(Math.max(0, ms) / 60000);
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}`;
}

/** "5,840 kg". */
export function formatVolume(kg: number): string {
  return `${Math.round(kg).toLocaleString('en-GB')} kg`;
}

/** "Mon 30 Nov". */
export function formatDay(iso: string): string {
  const d = new Date(iso);
  const weekday = d.toLocaleDateString('en-GB', { weekday: 'short' });
  const dayMonth = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  return `${weekday} ${dayMonth}`;
}

/** "28 Nov". */
export function formatShortDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

/**
 * Parses what the user typed into the kg field. Accepts a minus for counterweights and a comma
 * as decimal mark. Returns undefined while the text is not a number yet ("-", "1.").
 */
export function parseWeight(text: string): number | null | undefined {
  const t = text.trim().replace(',', '.');
  if (t === '' || t.toUpperCase() === 'BW') return null;
  if (!/^-?\d+(\.\d+)?$/.test(t)) return undefined;
  return Number(t);
}

/** Whole reps, 0 or more. Returns undefined for text that is not a whole number. */
export function parseReps(text: string): number | null | undefined {
  const t = text.trim();
  if (t === '') return null;
  if (!/^\d+$/.test(t)) return undefined;
  return Number(t);
}
