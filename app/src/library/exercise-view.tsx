/**
 * Exercise page and form (mock v2/Library.html, screen 2). New exercise: name, muscle group,
 * equipment and type, then Save. Own exercise: the same fields plus rest time, last result and
 * Remove. Built-in exercise: fields are read-only; only the rest time changes, and it can be
 * hidden instead of removed (D32), so old visits stay whole.
 */
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CARDIO_EQUIPMENT, formatCardioSet } from '@/cardio/cardio';
import { confirm } from '@/components/confirm';
import { ChevronDownIcon, ChevronLeftIcon } from '@/components/icons';
import { exerciseName, tr, useT } from '@/i18n';
import { Colors, Fonts, Radius, Spacing, Type } from '@/constants/theme';
import { DEFAULT_REST_S, formatRestChip } from '@/rest/rest';
import { RestSheet } from '@/rest/rest-sheet';
import { notifyChange, useStore, useStoreQuery } from '@/store/context';
import { formatDay, formatMinSec, formatWeight } from '@/workout/format';
import type { WorkoutSet } from '@/workout/workouts';

import {
  ExerciseNameError,
  KINDS,
  MUSCLE_GROUPS,
  createOwnExercise,
  equipmentLabel,
  equipmentOptions,
  getExercise,
  kindLabel,
  kindOf,
  lastResult,
  removeOwnExercise,
  setHidden,
  updateOwnExercise,
  type ExerciseKind,
  type LibraryExercise,
} from './library';

export interface ExerciseViewProps {
  /** Missing for a new exercise. */
  exerciseId?: string;
  onBack: () => void;
  /** After Save of a new exercise. */
  onCreated: (id: string) => void;
}

/** "18 kg × 12", "BW × 10", "12" (reps only), "1:15" (time), "30:00 · 5.2 km" (cardio). */
export function formatResultSet(
  s: Pick<WorkoutSet, 'weight_kg' | 'reps' | 'duration_s'> & Partial<Pick<WorkoutSet, 'distance_m' | 'speed_kmh' | 'level'>>,
  kind: ExerciseKind,
  equipment?: string | null,
): string {
  if (kind === 'cardio')
    return formatCardioSet({ duration_s: s.duration_s, distance_m: s.distance_m ?? null, speed_kmh: s.speed_kmh ?? null, level: s.level }, equipment);
  if (kind === 'time') return s.duration_s ? formatMinSec(s.duration_s) : '—';
  if (kind === 'reps') return s.reps === null ? '—' : String(s.reps);
  const kg = s.weight_kg === null ? tr().bw : `${formatWeight(s.weight_kg)} ${tr().unit.kg}`;
  return `${kg} × ${s.reps ?? '—'}`;
}

export function ExerciseView({ exerciseId, onBack, onCreated }: ExerciseViewProps) {
  const t = useT();
  const exercise = useStoreQuery((s) => (exerciseId ? getExercise(s, exerciseId) : Promise.resolve(null)), exerciseId ?? 'new');
  if (exerciseId && exercise === undefined) return <SafeAreaView style={styles.screen} />;
  if (exerciseId && !exercise) {
    return (
      <SafeAreaView style={styles.screen}>
        <Header title={t.library.exercise} onBack={onBack} />
        <Text style={styles.empty}>{t.library.notFound}</Text>
      </SafeAreaView>
    );
  }
  return <ExerciseForm key={exercise?.id ?? 'new'} exercise={exercise ?? null} onBack={onBack} onCreated={onCreated} />;
}

function Header({ title, onBack, action }: { title: string; onBack: () => void; action?: { label: string; onPress: () => void } }) {
  const t = useT();
  return (
    <View style={styles.header}>
      <Pressable onPress={onBack} style={styles.back} accessibilityRole="button" accessibilityLabel={t.back}>
        <ChevronLeftIcon color={Colors.textSoft} />
      </Pressable>
      <Text style={styles.title} accessibilityRole="header" numberOfLines={2}>
        {title}
      </Text>
      {action ? (
        <Pressable onPress={action.onPress} style={styles.action} accessibilityRole="button">
          <Text style={styles.actionText}>{action.label}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function ExerciseForm({
  exercise,
  onBack,
  onCreated,
}: {
  exercise: LibraryExercise | null;
  onBack: () => void;
  onCreated: (id: string) => void;
}) {
  const store = useStore();
  const t = useT();
  const isNew = !exercise;
  const editable = isNew || !!exercise.is_custom;
  const [name, setName] = useState(exercise ? exerciseName(exercise) : '');
  const [group, setGroup] = useState<string | null>(exercise?.muscle_group ?? null);
  const [equipment, setEquipment] = useState<string | null>(exercise?.equipment ?? null);
  const [kind, setKindState] = useState<ExerciseKind>(exercise ? kindOf(exercise) : 'weight_reps');
  // U9: Cardio brings the cardio equipment list and the Cardio group; leaving it drops cardio equipment.
  const setKind = (k: ExerciseKind) => {
    const cardioOnly = (e: string | null) => !!e && e !== 'other' && (CARDIO_EQUIPMENT as readonly string[]).includes(e);
    if (k === 'cardio') {
      if (!group) setGroup('Cardio');
      if (equipment && !cardioOnly(equipment) && equipment !== 'other') setEquipment(null);
    } else if (cardioOnly(equipment)) setEquipment(null);
    setKindState(k);
  };
  const [error, setError] = useState<string | null>(null);
  const [restSheet, setRestSheet] = useState(false);
  const last = useStoreQuery((s) => (exercise ? lastResult(s, exercise.id) : Promise.resolve(null)), exercise?.id ?? 'new');

  const save = async () => {
    const input = { name, muscle_group: group, equipment, kind };
    try {
      if (isNew) {
        const created = await createOwnExercise(store, input);
        notifyChange();
        onCreated(created.id);
      } else {
        await updateOwnExercise(store, exercise.id, input);
        notifyChange();
        onBack();
      }
    } catch (e) {
      if (e instanceof ExerciseNameError) setError(e.message);
      else throw e;
    }
  };

  const remove = async () => {
    if (!exercise) return;
    const ok = await confirm(
      t.library.removeTitle(exercise.name),
      t.library.removeText,
      t.remove,
      true,
    );
    if (!ok) return;
    await removeOwnExercise(store, exercise.id);
    notifyChange();
    onBack();
  };

  const toggleHidden = async () => {
    if (!exercise) return;
    await setHidden(store, exercise.id, !exercise.hidden_at);
    notifyChange();
  };

  return (
    <SafeAreaView style={styles.screen}>
      <Header
        title={isNew ? t.newExercise : exerciseName(exercise)}
        onBack={onBack}
        action={editable ? { label: t.save, onPress: save } : undefined}
      />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <Field label={t.library.name}>
          {editable ? (
            <TextInput
              value={name}
              onChangeText={(typed) => {
                setName(typed);
                setError(null);
              }}
              placeholder={t.library.namePlaceholder}
              placeholderTextColor={Colors.textFaint}
              style={styles.input}
              accessibilityLabel={t.library.name}
              autoFocus={isNew}
              returnKeyType="done"
            />
          ) : (
            <Text style={[styles.input, styles.readOnly]}>{name}</Text>
          )}
          {error ? (
            <Text style={styles.error} accessibilityRole="alert">
              {error}
            </Text>
          ) : null}
        </Field>
        <Choice
          label={t.library.group}
          value={group}
          options={MUSCLE_GROUPS.map((g) => ({ value: g, label: t.groups[g] }))}
          onChange={setGroup}
          editable={editable}
        />
        <Choice
          label={t.library.equipment}
          value={equipment}
          options={equipmentOptions(kind).map((e) => ({ value: e, label: capitalize(equipmentLabel(e) ?? e) }))}
          onChange={setEquipment}
          editable={editable}
        />
        <Field label={t.library.type}>
          <View style={styles.segment} accessibilityRole="radiogroup">
            {KINDS.map((k) => {
              const on = k === kind;
              return (
                <Pressable
                  key={k}
                  onPress={() => editable && setKind(k)}
                  disabled={!editable}
                  style={[styles.segmentItem, on && styles.segmentOn]}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on, disabled: !editable }}>
                  <Text style={[styles.segmentText, on && styles.segmentTextOn]} numberOfLines={1} adjustsFontSizeToFit>
                    {kindLabel(k)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Field>
        {kind === 'cardio' ? (
          <View style={styles.card}>
            <Text style={styles.cardText}>
              {t.library.cardioNote}
            </Text>
          </View>
        ) : exercise ? (
          <Field label={t.library.restTime}>
            <Pressable onPress={() => setRestSheet(true)} style={[styles.input, styles.inputRow]} accessibilityRole="button" accessibilityLabel={t.library.changeRest}>
              <Text style={styles.inputText}>{formatRestChip(exercise.rest_s ?? DEFAULT_REST_S)}</Text>
              <Text style={styles.link}>{t.library.change}</Text>
            </Pressable>
          </Field>
        ) : (
          <Text style={styles.note}>{t.library.restNote(formatRestChip(DEFAULT_REST_S))}</Text>
        )}
        {exercise ? (
          <View style={styles.card}>
            <Text style={styles.cardText}>
              {last
                ? t.library.last(last.sets.map((s) => formatResultSet(s, kindOf(exercise), exercise.equipment)).join(', '), formatDay(last.date))
                : t.library.notDone}
            </Text>
          </View>
        ) : null}
        {exercise && exercise.is_custom ? (
          <Pressable onPress={remove} style={[styles.ghost, styles.danger]} accessibilityRole="button">
            <Text style={styles.dangerText}>{t.library.removeExercise}</Text>
          </Pressable>
        ) : null}
        {exercise && !exercise.is_custom ? (
          <Pressable onPress={toggleHidden} style={styles.ghost} accessibilityRole="button">
            <Text style={styles.ghostText}>{exercise.hidden_at ? t.library.show : t.library.hide}</Text>
          </Pressable>
        ) : null}
        {exercise ? (
          <Text style={styles.warn}>
            {exercise.is_custom
              ? t.library.ownNote
              : t.library.builtInNote}
          </Text>
        ) : null}
      </ScrollView>
      {restSheet && exercise ? <RestSheet exercise={exercise} onClose={() => setRestSheet(false)} /> : null}
    </SafeAreaView>
  );
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      {children}
    </View>
  );
}

/** A field that opens its options below it (the mock's drop-down). */
function Choice({
  label,
  value,
  options,
  onChange,
  editable,
}: {
  label: string;
  value: string | null;
  options: { value: string; label: string }[];
  onChange: (v: string | null) => void;
  editable: boolean;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value)?.label ?? value ?? t.none;
  return (
    <Field label={label}>
      <Pressable
        onPress={() => editable && setOpen(!open)}
        disabled={!editable}
        style={[styles.input, styles.inputRow, !editable && styles.readOnly]}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${current}`}
        accessibilityState={{ expanded: open, disabled: !editable }}>
        <Text style={[styles.inputText, !value && styles.placeholder]}>{current}</Text>
        {editable ? <ChevronDownIcon color={Colors.textFaint} /> : null}
      </Pressable>
      {open ? (
        <View style={styles.options}>
          {[{ value: '', label: t.none }, ...options].map((o) => {
            const on = (value ?? '') === o.value;
            return (
              <Pressable
                key={o.value || 'none'}
                onPress={() => {
                  onChange(o.value || null);
                  setOpen(false);
                }}
                style={[styles.option, on && styles.optionOn]}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}>
                <Text style={[styles.optionText, on && styles.optionTextOn]}>{o.label}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </Field>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, padding: Spacing.lg },
  back: { width: 44, height: 44, borderRadius: Radius.sm, backgroundColor: Colors.surface, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, color: Colors.text, fontSize: 22, fontWeight: '700', fontFamily: Fonts.display },
  action: { paddingVertical: Spacing.sm, paddingLeft: Spacing.md },
  actionText: { color: Colors.accent, fontSize: 16, fontWeight: '600', fontFamily: Fonts.text },
  empty: { ...Type.body, color: Colors.textMuted, paddingHorizontal: Spacing.xl },
  body: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.xxl, gap: Spacing.md },
  field: { gap: 6 },
  label: { fontSize: 12, color: Colors.textMuted, fontFamily: Fonts.text },
  input: {
    minHeight: 44,
    borderRadius: 10,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: Spacing.md,
    color: Colors.text,
    fontSize: 15,
    fontFamily: Fonts.text,
  },
  readOnly: { color: Colors.textSoft, textAlignVertical: 'center', lineHeight: 42, opacity: 0.8 },
  inputRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  inputText: { color: Colors.text, fontSize: 15, fontFamily: Fonts.text },
  placeholder: { color: Colors.textFaint },
  link: { color: Colors.accent, fontSize: 14, fontWeight: '500', fontFamily: Fonts.text },
  error: { color: '#F2766A', fontSize: 13, fontFamily: Fonts.text },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  option: {
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    justifyContent: 'center',
  },
  optionOn: { backgroundColor: Colors.accent, borderColor: Colors.accent },
  optionText: { color: Colors.textSoft, fontSize: 13, fontFamily: Fonts.text },
  optionTextOn: { color: Colors.onAccent, fontWeight: '600' },
  segment: { flexDirection: 'row', backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.sm, padding: 3 },
  segmentItem: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 9 },
  segmentOn: { backgroundColor: Colors.surfaceRaised },
  segmentText: { color: Colors.textMuted, fontSize: 13, fontFamily: Fonts.text },
  segmentTextOn: { color: Colors.text, fontWeight: '600' },
  note: { color: Colors.textMuted, fontSize: 13, fontFamily: Fonts.text },
  card: { backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, padding: 14 },
  cardText: { color: Colors.textMuted, fontSize: 13, fontFamily: Fonts.text },
  ghost: { height: 44, borderRadius: Radius.sm, borderWidth: 1, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center' },
  ghostText: { color: Colors.text, fontSize: 14, fontFamily: Fonts.text },
  danger: { borderColor: '#5a2f2b' },
  dangerText: { color: '#F2766A', fontSize: 14, fontFamily: Fonts.text },
  warn: { color: '#F2B35A', fontSize: 12, fontFamily: Fonts.text },
});
