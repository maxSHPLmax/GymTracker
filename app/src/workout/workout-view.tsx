/**
 * Active workout (mock Workout.dc.html) without the rest bar (U2). Every edit is written to the
 * store at once; there is no save button. A workout from the plan (U6, mock v2/Plan.html screen D)
 * is 'ready' until Start: no clock, done marks disabled, and a footer with Start, Save to plan and
 * Discard.
 */
import { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CardioFields, CardioHeader } from '@/cardio/cardio-fields';
import { confirm } from '@/components/confirm';
import { CheckIcon, ChevronDownIcon, MoreIcon, PlayIcon } from '@/components/icons';
import { exerciseName, useT } from '@/i18n';
import { Colors, Fonts, Radius, Spacing } from '@/constants/theme';
import { kindOf, type ExerciseKind } from '@/library/library';
import { saveWorkoutToPlan, workoutPlanWeekday } from '@/plan/plan';
import { DEFAULT_REST_S, formatRestChip, getRestSwitches, isOver, loadRestState, nextOpenSet } from '@/rest/rest';
import { RestBar } from '@/rest/rest-bar';
import { RestSheet } from '@/rest/rest-sheet';
import {
  adjustCurrentRest,
  backgroundAlertsOff,
  beginRest,
  clearRest,
  dismissRest,
  skipCurrentRest,
  stopRestForSet,
} from '@/rest/service';
import { notifyChange, useStore, useStoreQuery } from '@/store/context';

import { formatClock, formatMinSec, formatPrevious, formatWeight, parseDuration, parseReps, parseWeight } from './format';
import {
  ExerciseBlock,
  SetView,
  Workout,
  addSet,
  deleteWorkout,
  finishWorkout,
  isEmptyWorkout,
  loadWorkout,
  removeExercise,
  removeSet,
  renameWorkout,
  startReadyWorkout,
  updateSet,
} from './workouts';

export interface WorkoutViewProps {
  workoutId: string;
  /** Back to Home; the workout keeps running. */
  onClose: () => void;
  onAddExercise: () => void;
  /** After finishing or discarding. */
  onDone: () => void;
}

export function WorkoutView({ workoutId, onClose, onAddExercise, onDone }: WorkoutViewProps) {
  const store = useStore();
  const t = useT();
  const tree = useStoreQuery((s) => loadWorkout(s, workoutId), workoutId);
  const planWeekday = useStoreQuery(
    async (s) => {
      const w = await s.get<Workout>('workout', workoutId);
      return w ? workoutPlanWeekday(s, w) : null;
    },
    workoutId,
  );
  const rest = useStoreQuery((s) => loadRestState(s));
  const switches = useStoreQuery((s) => getRestSwitches(s));
  const [now, setNow] = useState(() => Date.now());
  const [savedToPlan, setSavedToPlan] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  if (tree === undefined) return <View style={styles.screen} />;
  if (tree === null) {
    return (
      <SafeAreaView style={[styles.screen, styles.missing]}>
        <Text style={styles.muted}>{t.workout.missing}</Text>
        <Pressable onPress={onDone} style={styles.addExercise} accessibilityRole="button">
          <Text style={styles.addExerciseText}>{t.workout.backHome}</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  const { workout } = tree;
  const finished = workout.ended_at !== null;
  const ready = workout.status === 'ready' && !finished;
  const dayName = planWeekday ? t.weekdays[planWeekday - 1] : null;
  const shownRest = rest && rest.workoutId === workoutId && !rest.dismissed && !finished ? rest : null;
  const next = shownRest ? nextOpenSet(tree, shownRest.setId) : null;
  const highlight = shownRest && isOver(shownRest, now) ? (next?.setId ?? null) : null;

  const start = async () => {
    await startReadyWorkout(store, workoutId);
    notifyChange();
  };
  const saveToPlan = async () => {
    if (!dayName || !(await confirm(t.workout.saveToPlanTitle(dayName), t.workout.saveToPlanText(dayName), t.save))) return;
    await saveWorkoutToPlan(store, workoutId);
    setSavedToPlan(true);
    notifyChange();
  };
  const discard = async () => {
    if (!(await confirm(t.workout.discardTitle, t.workout.discardPlanText, t.discard, true))) return;
    await deleteWorkout(store, workoutId);
    await clearRest(store, workoutId);
    notifyChange();
    onDone();
  };
  const elapsed = (finished ? Date.parse(workout.ended_at!) : now) - Date.parse(workout.started_at);

  const finish = async () => {
    if (isEmptyWorkout(tree)) {
      if (!(await confirm(t.workout.discardTitle, t.workout.discardEmptyText, t.discard, true))) return;
      await deleteWorkout(store, workoutId);
    } else {
      if (!(await confirm(t.workout.finishTitle, t.workout.finishText, t.workout.finish))) return;
      await finishWorkout(store, workoutId);
    }
    await clearRest(store, workoutId);
    notifyChange();
    onDone();
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.header}>
        <Pressable onPress={onClose} style={styles.iconButton} accessibilityLabel={t.workout.minimise} accessibilityRole="button">
          <ChevronDownIcon color={Colors.textSoft} />
        </Pressable>
        <View style={styles.titleBox}>
          <TitleInput
            key={workout.name ?? ''}
            value={workout.name ?? ''}
            onCommit={async (name) => {
              await renameWorkout(store, workoutId, name);
              notifyChange();
            }}
          />
          {ready ? (
            <Text style={styles.notStarted}>{t.workout.notStarted}</Text>
          ) : (
            <Text style={styles.clock} accessibilityLabel={t.workout.time}>
              {formatClock(elapsed)}
            </Text>
          )}
        </View>
        {!finished && !ready ? (
          <Pressable onPress={finish} style={styles.finish} accessibilityRole="button">
            <Text style={styles.finishText}>{t.workout.finish}</Text>
          </Pressable>
        ) : null}
      </View>

      <ScrollView contentContainerStyle={[styles.body, shownRest && styles.bodyWithRest]} keyboardShouldPersistTaps="handled">
        {tree.exercises.map((block) => (
          <ExerciseCard key={block.item.id} block={block} ready={ready} workoutId={workoutId} highlight={highlight} />
        ))}
        <Pressable onPress={onAddExercise} style={styles.addExercise} accessibilityRole="button">
          <Text style={styles.addExerciseText}>{t.addExercise}</Text>
        </Pressable>
      </ScrollView>
      {ready ? (
        <View style={styles.footer}>
          <Pressable onPress={start} style={styles.start} accessibilityRole="button">
            <PlayIcon color={Colors.onAccent} />
            <Text style={styles.startText}>{t.workout.start}</Text>
          </Pressable>
          <View style={styles.footerLinks}>
            {dayName ? (
              <Pressable onPress={saveToPlan} accessibilityRole="button" style={styles.footerLink}>
                <Text style={styles.linkText}>{savedToPlan ? t.workout.savedToPlan(dayName) : t.workout.saveChanges(dayName)}</Text>
              </Pressable>
            ) : null}
            <Pressable onPress={discard} accessibilityRole="button" style={styles.footerLink}>
              <Text style={styles.discardText}>{t.discard}</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
      {shownRest && switches ? (
        <RestBar
          state={shownRest}
          now={now}
          next={next}
          switches={switches}
          alertsOff={backgroundAlertsOff()}
          onAdjust={(sign) => adjustCurrentRest(store, sign)}
          onSkip={() => skipCurrentRest(store)}
          onDismiss={() => dismissRest(store)}
        />
      ) : null}
    </SafeAreaView>
  );
}

function TitleInput({ value, onCommit }: { value: string; onCommit: (name: string) => void }) {
  const t = useT();
  const [text, setText] = useState(value);
  return (
    <TextInput
      value={text}
      onChangeText={setText}
      onEndEditing={() => text !== value && onCommit(text)}
      onBlur={() => text !== value && onCommit(text)}
      placeholder={t.workoutName}
      placeholderTextColor={Colors.text}
      style={styles.title}
      accessibilityLabel={t.workoutNameLabel}
      returnKeyType="done"
    />
  );
}

interface ExerciseCardProps {
  block: ExerciseBlock;
  ready: boolean;
  workoutId: string;
  /** The next set to do when a rest is over (outlined). */
  highlight: string | null;
}

function ExerciseCard({ block, ready, workoutId, highlight }: ExerciseCardProps) {
  const store = useStore();
  const [restSheet, setRestSheet] = useState(false);
  const t = useT();
  const name = exerciseName(block.exercise);
  const kind = kindOf(block.exercise);
  let working = 0;

  const options = async () => {
    if (!(await confirm(t.workout.removeTitle(name), t.workout.removeText, t.remove, true))) return;
    await removeExercise(store, block.item.id);
    notifyChange();
  };

  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <Text style={styles.exerciseName}>{name}</Text>
        {kind === 'cardio' ? (
          <Text style={[styles.chip, styles.chipText]}>{t.workout.noRestTimer}</Text>
        ) : (
          <Pressable
            onPress={() => setRestSheet(true)}
            style={styles.chip}
            accessibilityRole="button"
            accessibilityLabel={t.workout.restFor(name)}>
            <Text style={styles.chipText}>
              {t.workout.restChip} <Text style={styles.chipValue}>{formatRestChip(block.exercise.rest_s ?? DEFAULT_REST_S)}</Text>
            </Text>
          </Pressable>
        )}
        <Pressable onPress={options} style={styles.more} accessibilityLabel={t.workout.removeLabel(name)} accessibilityRole="button">
          <MoreIcon color={Colors.textMuted} />
        </Pressable>
      </View>
      {kind === 'cardio' ? (
        <View style={styles.grid}>
          <Text style={[styles.head, styles.colSet]}>{t.workout.head.set}</Text>
          <CardioHeader equipment={block.exercise.equipment} />
          <View style={styles.colDone} />
        </View>
      ) : (
      <View style={styles.grid}>
        <Text style={[styles.head, styles.colSet]}>{t.workout.head.set}</Text>
        <Text style={[styles.head, styles.colPrev]}>{t.workout.head.previous}</Text>
        {kind === 'weight_reps' ? <Text style={[styles.head, styles.colKg]}>{t.workout.head.kg}</Text> : null}
        {kind === 'time' ? (
          <Text style={[styles.head, styles.colTime]}>{t.workout.head.time}</Text>
        ) : (
          <Text style={[styles.head, styles.colReps]}>{t.workout.head.reps}</Text>
        )}
        <View style={styles.colDone} />
      </View>
      )}
      {block.sets.map((s) => {
        const label = s.set_type === 'warm_up' ? t.warmUpMark : String(++working);
        if (kind === 'cardio') {
          return (
            <CardioSetRow
              key={s.id}
              set={s}
              equipment={block.exercise.equipment}
              label={label}
              ready={ready}
              workoutId={workoutId}
              highlighted={s.id === highlight}
            />
          );
        }
        return (
          <SetRow key={s.id} set={s} kind={kind} label={label} ready={ready} workoutId={workoutId} highlighted={s.id === highlight} />
        );
      })}
      <Pressable
        onPress={async () => {
          await addSet(store, block.item.id);
          notifyChange();
        }}
        style={styles.addSet}
        accessibilityRole="button">
        <Text style={styles.addSetText}>{t.addSet}</Text>
      </Pressable>
      {restSheet ? <RestSheet exercise={block.exercise} onClose={() => setRestSheet(false)} /> : null}
    </View>
  );
}

interface SetRowProps {
  set: SetView;
  /** U3: weight and reps, reps only (no kg field) or time (an m:ss field); cardio has its own row. */
  kind: ExerciseKind;
  label: string;
  ready: boolean;
  workoutId: string;
  highlighted: boolean;
}

function SetRow({ set, kind, label, ready, workoutId, highlighted }: SetRowProps) {
  const store = useStore();
  const t = useT();
  const [kg, setKg] = useState(set.weight_kg === null ? '' : formatWeight(set.weight_kg));
  const [reps, setReps] = useState(set.reps === null ? '' : String(set.reps));
  const [time, setTime] = useState(set.duration_s === null ? '' : formatMinSec(set.duration_s));
  const done = !!set.done;

  const write = async (patch: Parameters<typeof updateSet>[2]) => {
    await updateSet(store, set.id, patch);
    notifyChange();
  };

  const kgPlaceholder = set.previous ? formatWeight(set.previous.weight_kg) : t.bw;
  const repsPlaceholder = set.previous?.reps != null ? String(set.previous.reps) : '';
  const timePlaceholder = set.previous?.duration_s ? formatMinSec(set.previous.duration_s) : '0:00';

  return (
    <View style={[styles.grid, styles.row, done && styles.rowDone, highlighted && styles.rowNext]}>
      <Pressable
        style={styles.colSet}
        onPress={() => write({ set_type: set.set_type === 'warm_up' ? 'normal' : 'warm_up' })}
        onLongPress={async () => {
          if (!(await confirm(t.workout.removeSetTitle, t.workout.removeSetText(label), t.remove, true))) return;
          await removeSet(store, set.id);
          notifyChange();
        }}
        accessibilityLabel={t.workout.set(label)}
        accessibilityHint={t.workout.hintSet}>
        <Text style={styles.setLabel}>{label}</Text>
      </Pressable>
      <Text style={[styles.prev, styles.colPrev]} numberOfLines={1}>
        {formatPrevious(set.previous, kind)}
      </Text>
      {kind === 'weight_reps' ? (
        <TextInput
          value={kg}
          onChangeText={(typed) => {
            setKg(typed);
            const v = parseWeight(typed);
            if (v !== undefined) write({ weight_kg: v });
          }}
          placeholder={kgPlaceholder}
          placeholderTextColor={Colors.textFaint}
          keyboardType={Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'numeric'}
          inputMode="decimal"
          style={[styles.cell, styles.colKg]}
          accessibilityLabel={`${t.workout.set(label)} ${t.field.kg}`}
          selectTextOnFocus
        />
      ) : null}
      {kind === 'time' ? (
        <TextInput
          value={time}
          onChangeText={(typed) => {
            setTime(typed);
            const v = parseDuration(typed);
            if (v !== undefined) write({ duration_s: v });
          }}
          placeholder={timePlaceholder}
          placeholderTextColor={Colors.textFaint}
          keyboardType={Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'default'}
          style={[styles.cell, styles.colTime]}
          accessibilityLabel={`${t.workout.set(label)} ${t.field.time}`}
          selectTextOnFocus
        />
      ) : (
        <TextInput
          value={reps}
          onChangeText={(typed) => {
            setReps(typed);
            const v = parseReps(typed);
            if (v !== undefined) write({ reps: v });
          }}
          placeholder={repsPlaceholder}
          placeholderTextColor={Colors.textFaint}
          keyboardType="number-pad"
          inputMode="numeric"
          style={[styles.cell, styles.colReps]}
          accessibilityLabel={`${t.workout.set(label)} ${t.field.reps}`}
          selectTextOnFocus
        />
      )}
      <DoneButton set={set} label={label} ready={ready} workoutId={workoutId} />
    </View>
  );
}

/** Done mark shared by both rows: ticking starts the rest (none for cardio), unticking stops it. */
function DoneButton({ set, label, ready, workoutId }: { set: SetView; label: string; ready: boolean; workoutId: string }) {
  const store = useStore();
  const t = useT();
  const done = !!set.done;
  return (
    <Pressable
      onPress={async () => {
        await updateSet(store, set.id, { done: !done });
        notifyChange();
        // U2: ticking a set starts the rest; unticking it stops the rest it started.
        if (!done) await beginRest(store, workoutId, set.id);
        else await stopRestForSet(store, set.id);
      }}
      disabled={ready}
      style={[styles.check, styles.colDone, done ? styles.checkOn : styles.checkOff, ready && styles.checkDisabled]}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: done, disabled: ready }}
      accessibilityHint={ready ? t.workout.hintStart : undefined}
      accessibilityLabel={t.workout.setDone(label)}>
      <CheckIcon color={done ? Colors.onAccent : Colors.textFaint} />
    </Pressable>
  );
}

/** U9: a cardio set (time, km, km/h, level or incline); no warm-up, no rest timer. */
function CardioSetRow({ set, equipment, label, ready, workoutId, highlighted }: Omit<SetRowProps, 'kind'> & { equipment: string | null }) {
  const store = useStore();
  const t = useT();
  return (
    <View style={[styles.grid, styles.row, !!set.done && styles.rowDone, highlighted && styles.rowNext]}>
      <Pressable
        style={styles.colSet}
        onLongPress={async () => {
          if (!(await confirm(t.workout.removeSetTitle, t.workout.removeSetText(label), t.remove, true))) return;
          await removeSet(store, set.id);
          notifyChange();
        }}
        accessibilityLabel={t.workout.set(label)}
        accessibilityHint={t.workout.hintRemove}>
        <Text style={styles.setLabel}>{label}</Text>
      </Pressable>
      <CardioFields
        values={set}
        equipment={equipment}
        previous={set.previous}
        label={t.workout.set(label)}
        onChange={async (patch) => {
          await updateSet(store, set.id, patch);
          notifyChange();
        }}
      />
      <DoneButton set={set} label={label} ready={ready} workoutId={workoutId} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  missing: { padding: Spacing.xl, gap: Spacing.lg, justifyContent: 'center' },
  muted: { color: Colors.textMuted, fontSize: 15, fontFamily: Fonts.text },
  header: {
    paddingTop: Spacing.lg,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: Radius.sm,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleBox: { flex: 1 },
  title: { color: Colors.text, fontWeight: '600', fontSize: 16, padding: 0, fontFamily: Fonts.text },
  clock: { color: Colors.accent, fontSize: 15, fontFamily: Fonts.display },
  finish: { height: 40, paddingHorizontal: Spacing.lg, borderRadius: 10, backgroundColor: Colors.accent, justifyContent: 'center' },
  finishText: { color: Colors.onAccent, fontWeight: '700', fontSize: 15, fontFamily: Fonts.text },
  body: { padding: Spacing.lg, gap: 14, paddingBottom: 48 },
  card: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.lg,
    padding: 14,
    gap: Spacing.sm,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  exerciseName: { color: Colors.text, fontWeight: '700', fontSize: 16, fontFamily: Fonts.text },
  more: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  head: { fontSize: 11, color: Colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.5, fontFamily: Fonts.text },
  colSet: { width: 36 },
  colPrev: { flex: 1 },
  colKg: { width: 70 },
  colReps: { width: 58 },
  colTime: { width: 76 },
  colDone: { width: 44 },
  row: { height: 44, borderRadius: 10, paddingLeft: 6 },
  rowDone: { backgroundColor: Colors.accentTint },
  rowNext: { borderWidth: 2, borderColor: Colors.accent },
  bodyWithRest: { paddingBottom: 160 },
  chip: {
    marginLeft: 'auto',
    marginRight: 4,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    borderRadius: 999,
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  chipText: { color: Colors.textSoft, fontSize: 12, fontWeight: '600', fontFamily: Fonts.text },
  chipValue: { color: Colors.accent },
  setLabel: { fontWeight: '600', color: Colors.textSoft, fontSize: 15, fontFamily: Fonts.text },
  prev: { fontSize: 13, color: Colors.textMuted, fontFamily: Fonts.text },
  cell: {
    height: 36,
    borderRadius: 8,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    textAlign: 'center',
    fontWeight: '600',
    fontSize: 15,
    color: Colors.text,
    padding: 0,
    fontFamily: Fonts.text,
  },
  check: { height: 36, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: Colors.accent },
  checkOff: { backgroundColor: Colors.border },
  checkDisabled: { opacity: 0.35 },
  notStarted: { color: Colors.textMuted, fontSize: 13, fontFamily: Fonts.text },
  footer: {
    paddingTop: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.xl,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    backgroundColor: Colors.background,
    gap: Spacing.sm,
  },
  start: {
    height: 56,
    borderRadius: Radius.lg,
    backgroundColor: Colors.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  startText: { color: Colors.onAccent, fontSize: 17, fontWeight: '700', fontFamily: Fonts.text },
  footerLinks: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: Spacing.lg },
  footerLink: { paddingVertical: Spacing.sm },
  linkText: { color: Colors.accent, fontSize: 14, fontWeight: '600', fontFamily: Fonts.text },
  discardText: { color: Colors.textMuted, fontSize: 14, fontWeight: '600', fontFamily: Fonts.text },
  addSet: {
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: Colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addSetText: { color: Colors.textSoft, fontSize: 14, fontWeight: '500', fontFamily: Fonts.text },
  addExercise: {
    height: 48,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addExerciseText: { color: Colors.accent, fontWeight: '600', fontSize: 15, fontFamily: Fonts.text },
});
