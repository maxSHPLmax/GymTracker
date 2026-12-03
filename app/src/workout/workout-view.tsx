/**
 * Active workout (mock Workout.dc.html) without the rest bar (U2). Every edit is written to the
 * store at once; there is no save button.
 */
import { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { confirm } from '@/components/confirm';
import { CheckIcon, ChevronDownIcon, MoreIcon } from '@/components/icons';
import { Colors, Fonts, Radius, Spacing } from '@/constants/theme';
import { notifyChange, useStore, useStoreQuery } from '@/store/context';

import { formatClock, formatPrevious, formatWeight, parseReps, parseWeight } from './format';
import {
  DEFAULT_WORKOUT_NAME,
  ExerciseBlock,
  SetView,
  addSet,
  deleteWorkout,
  finishWorkout,
  isEmptyWorkout,
  loadWorkout,
  removeExercise,
  removeSet,
  renameWorkout,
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
  const tree = useStoreQuery((s) => loadWorkout(s, workoutId), workoutId);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  if (tree === undefined) return <View style={styles.screen} />;
  if (tree === null) {
    return (
      <SafeAreaView style={[styles.screen, styles.missing]}>
        <Text style={styles.muted}>This workout no longer exists.</Text>
        <Pressable onPress={onDone} style={styles.addExercise} accessibilityRole="button">
          <Text style={styles.addExerciseText}>Back to Home</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  const { workout } = tree;
  const finished = workout.ended_at !== null;
  const elapsed = (finished ? Date.parse(workout.ended_at!) : now) - Date.parse(workout.started_at);

  const finish = async () => {
    if (isEmptyWorkout(tree)) {
      if (!(await confirm('Discard workout?', 'Nothing was logged in this workout.', 'Discard', true))) return;
      await deleteWorkout(store, workoutId);
    } else {
      if (!(await confirm('Finish workout?', 'Sets without values are removed.', 'Finish'))) return;
      await finishWorkout(store, workoutId);
    }
    notifyChange();
    onDone();
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.header}>
        <Pressable onPress={onClose} style={styles.iconButton} accessibilityLabel="Minimise workout" accessibilityRole="button">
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
          <Text style={styles.clock} accessibilityLabel="Workout time">
            {formatClock(elapsed)}
          </Text>
        </View>
        {!finished ? (
          <Pressable onPress={finish} style={styles.finish} accessibilityRole="button">
            <Text style={styles.finishText}>Finish</Text>
          </Pressable>
        ) : null}
      </View>

      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        {tree.exercises.map((block) => (
          <ExerciseCard key={block.item.id} block={block} />
        ))}
        <Pressable onPress={onAddExercise} style={styles.addExercise} accessibilityRole="button">
          <Text style={styles.addExerciseText}>+ Add exercise</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function TitleInput({ value, onCommit }: { value: string; onCommit: (name: string) => void }) {
  const [text, setText] = useState(value);
  return (
    <TextInput
      value={text}
      onChangeText={setText}
      onEndEditing={() => text !== value && onCommit(text)}
      onBlur={() => text !== value && onCommit(text)}
      placeholder={DEFAULT_WORKOUT_NAME}
      placeholderTextColor={Colors.text}
      style={styles.title}
      accessibilityLabel="Workout name"
      returnKeyType="done"
    />
  );
}

function ExerciseCard({ block }: { block: ExerciseBlock }) {
  const store = useStore();
  let working = 0;

  const options = async () => {
    if (!(await confirm(`Remove ${block.exercise.name}?`, 'Its sets in this workout are removed too.', 'Remove', true))) return;
    await removeExercise(store, block.item.id);
    notifyChange();
  };

  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <Text style={styles.exerciseName}>{block.exercise.name}</Text>
        <Pressable onPress={options} style={styles.more} accessibilityLabel={`Remove ${block.exercise.name}`} accessibilityRole="button">
          <MoreIcon color={Colors.textMuted} />
        </Pressable>
      </View>
      <View style={styles.grid}>
        <Text style={[styles.head, styles.colSet]}>Set</Text>
        <Text style={[styles.head, styles.colPrev]}>Previous</Text>
        <Text style={[styles.head, styles.colKg]}>kg</Text>
        <Text style={[styles.head, styles.colReps]}>Reps</Text>
        <View style={styles.colDone} />
      </View>
      {block.sets.map((s) => {
        const label = s.set_type === 'warm_up' ? 'W' : String(++working);
        return <SetRow key={s.id} set={s} label={label} />;
      })}
      <Pressable
        onPress={async () => {
          await addSet(store, block.item.id);
          notifyChange();
        }}
        style={styles.addSet}
        accessibilityRole="button">
        <Text style={styles.addSetText}>+ Add set</Text>
      </Pressable>
    </View>
  );
}

function SetRow({ set, label }: { set: SetView; label: string }) {
  const store = useStore();
  const [kg, setKg] = useState(set.weight_kg === null ? '' : formatWeight(set.weight_kg));
  const [reps, setReps] = useState(set.reps === null ? '' : String(set.reps));
  const done = !!set.done;

  const write = async (patch: Parameters<typeof updateSet>[2]) => {
    await updateSet(store, set.id, patch);
    notifyChange();
  };

  const kgPlaceholder = set.previous ? formatWeight(set.previous.weight_kg) : 'BW';
  const repsPlaceholder = set.previous?.reps != null ? String(set.previous.reps) : '';

  return (
    <View style={[styles.grid, styles.row, done && styles.rowDone]}>
      <Pressable
        style={styles.colSet}
        onPress={() => write({ set_type: set.set_type === 'warm_up' ? 'normal' : 'warm_up' })}
        onLongPress={async () => {
          if (!(await confirm('Remove set?', `Set ${label} is removed from this workout.`, 'Remove', true))) return;
          await removeSet(store, set.id);
          notifyChange();
        }}
        accessibilityLabel={`Set ${label}`}
        accessibilityHint="Tap to switch warm-up, long press to remove">
        <Text style={styles.setLabel}>{label}</Text>
      </Pressable>
      <Text style={[styles.prev, styles.colPrev]} numberOfLines={1}>
        {formatPrevious(set.previous)}
      </Text>
      <TextInput
        value={kg}
        onChangeText={(t) => {
          setKg(t);
          const v = parseWeight(t);
          if (v !== undefined) write({ weight_kg: v });
        }}
        placeholder={kgPlaceholder}
        placeholderTextColor={Colors.textFaint}
        keyboardType={Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'numeric'}
        inputMode="decimal"
        style={[styles.cell, styles.colKg]}
        accessibilityLabel={`Set ${label} kg`}
        selectTextOnFocus
      />
      <TextInput
        value={reps}
        onChangeText={(t) => {
          setReps(t);
          const v = parseReps(t);
          if (v !== undefined) write({ reps: v });
        }}
        placeholder={repsPlaceholder}
        placeholderTextColor={Colors.textFaint}
        keyboardType="number-pad"
        inputMode="numeric"
        style={[styles.cell, styles.colReps]}
        accessibilityLabel={`Set ${label} reps`}
        selectTextOnFocus
      />
      <Pressable
        onPress={() => write({ done: !done })}
        style={[styles.check, styles.colDone, done ? styles.checkOn : styles.checkOff]}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: done }}
        accessibilityLabel={`Set ${label} done`}>
        <CheckIcon color={done ? Colors.onAccent : Colors.textFaint} />
      </Pressable>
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
  colDone: { width: 44 },
  row: { height: 44, borderRadius: 10, paddingLeft: 6 },
  rowDone: { backgroundColor: Colors.accentTint },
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
