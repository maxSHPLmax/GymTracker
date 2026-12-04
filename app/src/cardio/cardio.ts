/**
 * U9 cardio (D37), pure logic: equipment, the level or incline label, the value calculated from
 * the other two of time, distance and speed, pace, parsing and text. Only typed values are stored;
 * a calculated value is shown, never saved. Distances are stored in metres, typed and shown in km.
 */

export const CARDIO_EQUIPMENT = [
  'treadmill',
  'stair_stepper',
  'exercise_bike',
  'rowing_machine',
  'elliptical',
  'outdoors',
  'other',
] as const;
export type CardioEquipment = (typeof CARDIO_EQUIPMENT)[number];

export const CARDIO_EQUIPMENT_LABELS: Record<Exclude<CardioEquipment, 'other'>, string> = {
  treadmill: 'treadmill',
  stair_stepper: 'stair stepper',
  exercise_bike: 'exercise bike',
  rowing_machine: 'rowing machine',
  elliptical: 'elliptical',
  outdoors: 'outdoors',
};

/** "Incline" (shown in %) for a treadmill, "Level" for stepper, bike and elliptical, else none. */
export function levelKind(equipment: string | null | undefined): 'incline' | 'level' | null {
  if (equipment === 'treadmill') return 'incline';
  if (equipment === 'stair_stepper' || equipment === 'exercise_bike' || equipment === 'elliptical') return 'level';
  return null;
}

export interface CardioValues {
  duration_s: number | null;
  distance_m: number | null;
  speed_kmh: number | null;
}

export type CardioField = 'duration_s' | 'distance_m' | 'speed_kmh';

/**
 * When exactly two of time, distance and speed are known, the third: speed = distance / time,
 * distance = speed × time, time = distance / speed. Null when it cannot be calculated.
 */
export function derived(v: CardioValues): { field: CardioField; value: number } | null {
  const t = v.duration_s && v.duration_s > 0 ? v.duration_s : null;
  const d = v.distance_m && v.distance_m > 0 ? v.distance_m : null;
  const s = v.speed_kmh && v.speed_kmh > 0 ? v.speed_kmh : null;
  if (t && d && !s) return { field: 'speed_kmh', value: d / 1000 / (t / 3600) };
  if (t && s && !d) return { field: 'distance_m', value: (s * t) / 3.6 };
  if (d && s && !t) return { field: 'duration_s', value: Math.round((d / 1000 / s) * 3600) };
  return null;
}

/** Time, distance and speed with the calculated one filled in. */
export function effective(v: CardioValues): CardioValues {
  const out = { duration_s: v.duration_s ?? null, distance_m: v.distance_m ?? null, speed_kmh: v.speed_kmh ?? null };
  const d = derived(out);
  if (d) out[d.field] = d.value;
  return out;
}

/** Seconds per km for a speed in km/h; null without a speed. */
export function paceFromSpeed(kmh: number | null): number | null {
  return kmh && kmh > 0 ? 3600 / kmh : null;
}

// ---------- parsing ----------

/**
 * Cardio time: "30:00" (minutes and seconds), "1:05:00" (hours) or a plain number of minutes
 * ("30"). Null for empty text, undefined while it is not a time yet.
 */
export function parseCardioTime(text: string): number | null | undefined {
  const t = text.trim().replace(/\./g, ':');
  if (t === '') return null;
  const hms = /^(\d{1,2}):(\d{2}):(\d{2})$/.exec(t);
  if (hms) {
    const [h, m, s] = [Number(hms[1]), Number(hms[2]), Number(hms[3])];
    return m < 60 && s < 60 ? h * 3600 + m * 60 + s : undefined;
  }
  const ms = /^(\d{1,3}):(\d{2})$/.exec(t);
  if (ms) return Number(ms[2]) < 60 ? Number(ms[1]) * 60 + Number(ms[2]) : undefined;
  if (/^\d{1,3}$/.test(t)) return Number(t) * 60;
  return undefined;
}

function parseDecimal(text: string, allowNegative = false): number | null | undefined {
  const t = text.trim().replace(',', '.').replace(/%$/, '').trim();
  if (t === '') return null;
  const re = allowNegative ? /^-?\d+(\.\d+)?$/ : /^\d+(\.\d+)?$/;
  if (!re.test(t)) return undefined;
  return Number(t);
}

/** Km typed ("5.2", "5,2") → metres. */
export function parseKm(text: string): number | null | undefined {
  const v = parseDecimal(text);
  return v === null || v === undefined ? v : Math.round(v * 1000);
}

export function parseSpeed(text: string): number | null | undefined {
  return parseDecimal(text);
}

/** Level or incline; an incline may be negative and may end in "%". */
export function parseLevel(text: string): number | null | undefined {
  return parseDecimal(text, true);
}

// ---------- text ----------

function round(v: number, digits: number): number {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
}

/** "30:00", "1:05:00". */
export function formatCardioTime(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

/** Metres → "5.2" (km, at most two decimals). */
export function formatKm(metres: number): string {
  return String(round(metres / 1000, 2));
}

/** "10.4". */
export function formatSpeed(kmh: number): string {
  return round(kmh, 1).toFixed(1);
}

/** "5:46" (per km). */
export function formatPace(secondsPerKm: number): string {
  const total = Math.round(secondsPerKm);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export function formatLevel(level: number, equipment: string | null | undefined): string {
  return levelKind(equipment) === 'incline' ? `${round(level, 1)}%` : String(round(level, 1));
}

export interface CardioSetLike extends CardioValues {
  level?: number | null;
}

/** A logged set as typed: "30:00 · 5.2 km · level 8", "15:00 · incline 2%". "—" when empty. */
export function formatCardioSet(s: CardioSetLike, equipment: string | null | undefined): string {
  const parts: string[] = [];
  if (s.duration_s) parts.push(formatCardioTime(s.duration_s));
  if (s.distance_m) parts.push(`${formatKm(s.distance_m)} km`);
  if (s.speed_kmh) parts.push(`${formatSpeed(s.speed_kmh)} km/h`);
  if (s.level !== null && s.level !== undefined) {
    const kind = levelKind(equipment);
    parts.push(kind === 'incline' ? `incline ${formatLevel(s.level, equipment)}` : `level ${formatLevel(s.level, equipment)}`);
  }
  return parts.length ? parts.join(' · ') : '—';
}
