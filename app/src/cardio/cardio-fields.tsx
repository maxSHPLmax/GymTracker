/**
 * U9 cardio set fields (mock v2/Cardio.html, screen 2), shared by the workout and the plan: Time,
 * Km, Km/h and, for equipment that has one, Level or Incline. When two of time, distance and speed
 * are typed, the third is shown read-only with a dashed border and is not saved.
 */
import { useState } from 'react';
import { Platform, StyleSheet, Text, TextInput, View } from 'react-native';

import { decimal, tr, useT } from '@/i18n';
import { Colors, Fonts } from '@/constants/theme';

import {
  derived,
  formatCardioTime,
  formatKm,
  formatLevel,
  formatSpeed,
  levelKind,
  parseCardioTime,
  parseKm,
  parseLevel,
  parseSpeed,
  type CardioField,
} from './cardio';

export interface CardioSetValues {
  duration_s: number | null;
  distance_m: number | null;
  speed_kmh: number | null;
  level: number | null;
}

export type CardioPatch = Partial<CardioSetValues>;

export function levelHeader(equipment: string | null | undefined): string | null {
  const kind = levelKind(equipment);
  return kind === 'incline' ? tr().cardio.head.incline : kind === 'level' ? tr().cardio.head.level : null;
}

/** Column titles in the same widths as the fields. */
export function CardioHeader({ equipment }: { equipment: string | null | undefined }) {
  const { head } = useT().cardio;
  const level = levelHeader(equipment);
  return (
    <>
      <Text style={[styles.head, styles.col]}>{head.time}</Text>
      <Text style={[styles.head, styles.col]}>{head.km}</Text>
      <Text style={[styles.head, styles.col]}>{head.kmh}</Text>
      {level ? <Text style={[styles.head, styles.col]}>{level}</Text> : null}
    </>
  );
}

const keyboardDecimal = Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'numeric';

function text(v: number | null | undefined, format: (n: number) => string): string {
  return v === null || v === undefined ? '' : format(v);
}

interface Props {
  values: CardioSetValues;
  equipment: string | null | undefined;
  onChange: (patch: CardioPatch) => void;
  /** "Set 1" or "Running set 1": the start of every field's accessibility label. */
  label: string;
  /** Last time's values, shown as placeholders. */
  previous?: Partial<CardioSetValues> | null;
}

export function CardioFields({ values, equipment, onChange, label, previous }: Props) {
  const t = useT();
  const names: Record<CardioField | 'level', string> = { duration_s: t.field.time, distance_m: t.field.km, speed_kmh: t.field.kmh, level: t.field.level };
  const [time, setTime] = useState(text(values.duration_s, formatCardioTime));
  const [km, setKm] = useState(text(values.distance_m, formatKm));
  const [speed, setSpeed] = useState(text(values.speed_kmh, formatSpeed));
  const [level, setLevel] = useState(text(values.level, (n) => decimal(String(n))));
  const kind = levelKind(equipment);

  // The calculated value follows what is typed now, also before the store has it.
  const now = {
    duration_s: parseCardioTime(time) ?? null,
    distance_m: parseKm(km) ?? null,
    speed_kmh: parseSpeed(speed) ?? null,
  };
  const calc = derived(now);

  const calculated = (field: CardioField, shown: string) => (
    <View style={[styles.cell, styles.col, styles.derived]} accessibilityLabel={`${label} ${t.cardio.calculated(names[field], shown)}`}>
      <Text style={styles.derivedText} numberOfLines={1}>
        {shown}
      </Text>
    </View>
  );

  const field = (
    f: CardioField | 'level',
    value: string,
    set: (typed: string) => void,
    parse: (typed: string) => number | null | undefined,
    placeholder: string,
    keyboard: 'default' | 'numeric' | 'numbers-and-punctuation',
  ) => (
    <TextInput
      value={value}
      onChangeText={(typed) => {
        set(typed);
        const v = parse(typed);
        if (v !== undefined) onChange({ [f]: v });
      }}
      placeholder={placeholder}
      placeholderTextColor={Colors.textFaint}
      keyboardType={keyboard}
      inputMode={f === 'duration_s' ? 'text' : 'decimal'}
      style={[styles.cell, styles.col]}
      accessibilityLabel={`${label} ${names[f]}`}
      selectTextOnFocus
    />
  );

  const p = previous ?? {};
  return (
    <>
      {calc?.field === 'duration_s'
        ? calculated('duration_s', formatCardioTime(calc.value))
        : field('duration_s', time, setTime, parseCardioTime, text(p.duration_s, formatCardioTime) || t.cardio.timePlaceholder, Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'default')}
      {calc?.field === 'distance_m'
        ? calculated('distance_m', formatKm(calc.value))
        : field('distance_m', km, setKm, parseKm, text(p.distance_m, formatKm) || t.unit.km, keyboardDecimal)}
      {calc?.field === 'speed_kmh'
        ? calculated('speed_kmh', formatSpeed(calc.value))
        : field('speed_kmh', speed, setSpeed, parseSpeed, text(p.speed_kmh, formatSpeed) || t.unit.kmh, keyboardDecimal)}
      {kind
        ? field(
            'level',
            level,
            setLevel,
            parseLevel,
            text(p.level, (n) => formatLevel(n, equipment)) || (kind === 'incline' ? '%' : t.cardio.levelPlaceholder),
            keyboardDecimal,
          )
        : null}
    </>
  );
}

const styles = StyleSheet.create({
  head: { fontSize: 11, color: Colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.5, fontFamily: Fonts.text },
  col: { flexGrow: 1, flexBasis: 0, minWidth: 0 },
  cell: {
    height: 36,
    borderRadius: 8,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    textAlign: 'center',
    fontWeight: '600',
    fontSize: 14,
    color: Colors.text,
    padding: 0,
    fontFamily: Fonts.text,
  },
  derived: { borderStyle: 'dashed', borderColor: Colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  derivedText: { color: Colors.textMuted, fontWeight: '500', fontSize: 14, fontFamily: Fonts.text },
});
