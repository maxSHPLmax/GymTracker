/**
 * Visit details (mock v2/HistoryDetails.html, screen 1): duration with start and end time, sets
 * and volume, the exercises in order with their done sets (warm-ups marked W), notes, a "New best
 * 1RM" tag, "Repeat this workout", and a ⋯ menu with Rename and Delete visit.
 */
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { formatCardioSet } from '@/cardio/cardio';
import { confirm } from '@/components/confirm';
import { ChevronLeftIcon, MoreIcon } from '@/components/icons';
import { exerciseName, useT } from '@/i18n';
import { Colors, Fonts, Radius, Spacing, Type } from '@/constants/theme';
import { notifyChange, useStore, useStoreQuery } from '@/store/context';
import { formatClockTime, formatDay, formatDuration, formatWhole } from '@/workout/format';
import { deleteWorkout, loadWorkout, renameWorkout, repeatWorkout, summarize, workoutName } from '@/workout/workouts';

import { newBestMap } from './history';
import { formatSet, isWorkingSet } from './stats';

interface Props {
  workoutId: string;
  onBack: () => void;
  /** After Repeat this workout: open the new (or the unfinished) workout. */
  onOpenWorkout: (workoutId: string) => void;
}

export function VisitView({ workoutId, onBack, onOpenWorkout }: Props) {
  const store = useStore();
  const t = useT();
  const data = useStoreQuery(async (s) => {
    const tree = await loadWorkout(s, workoutId);
    if (!tree || tree.workout.deleted_at) return null;
    return { tree, summary: await summarize(s, tree.workout), bests: (await newBestMap(s)).get(workoutId) ?? new Set<string>() };
  }, workoutId);
  const [menu, setMenu] = useState(false);
  const [renaming, setRenaming] = useState(false);

  if (data === undefined) return <SafeAreaView style={styles.screen} edges={['top']} />;
  if (data === null) {
    return (
      <SafeAreaView style={styles.screen} edges={['top']}>
        <View style={styles.header}>
          <BackButton onBack={onBack} label={t.history.title} />
        </View>
        <Text style={[styles.empty, styles.pad]}>{t.visit.gone}</Text>
      </SafeAreaView>
    );
  }

  const { tree, summary, bests } = data;
  const name = workoutName(tree.workout.name);

  const remove = async () => {
    setMenu(false);
    if (!(await confirm(t.visit.deleteTitle, t.visit.deleteText(name, formatDay(tree.workout.started_at)), t.delete, true))) return;
    await deleteWorkout(store, workoutId);
    notifyChange();
    onBack();
  };
  const repeat = async () => {
    const w = await repeatWorkout(store, workoutId);
    if (!w) return;
    notifyChange();
    onOpenWorkout(w.id);
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.header}>
        <BackButton onBack={onBack} label={`${t.history.title} · ${formatDay(tree.workout.started_at)}`} />
        <View style={styles.titleRow}>
          {renaming ? (
            <RenameInput
              value={tree.workout.name ?? ''}
              onDone={async (text) => {
                setRenaming(false);
                if (text !== (tree.workout.name ?? '')) {
                  await renameWorkout(store, workoutId, text);
                  notifyChange();
                }
              }}
            />
          ) : (
            <Text style={styles.title} accessibilityRole="header" numberOfLines={1}>
              {name}
            </Text>
          )}
          <Pressable onPress={() => setMenu((m) => !m)} style={styles.more} accessibilityRole="button" accessibilityLabel={t.visit.options}>
            <MoreIcon color={Colors.textMuted} />
          </Pressable>
        </View>
        {menu ? (
          <View style={styles.menu}>
            <Pressable
              onPress={() => {
                setMenu(false);
                setRenaming(true);
              }}
              style={styles.menuItem}
              accessibilityRole="button">
              <Text style={styles.menuText}>{t.visit.rename}</Text>
            </Pressable>
            <Pressable onPress={remove} style={styles.menuItem} accessibilityRole="button">
              <Text style={[styles.menuText, styles.danger]}>{t.visit.delete}</Text>
            </Pressable>
          </View>
        ) : null}
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.stats}>
          <View>
            <Text style={styles.statValue}>{formatDuration(summary.durationMs)}</Text>
            <Text style={styles.statLabel}>
              {t.visit.fromTo(formatClockTime(summary.started_at), formatClockTime(summary.ended_at))}
            </Text>
          </View>
          <View>
            <Text style={styles.statValue}>{summary.sets}</Text>
            <Text style={styles.statLabel}>{t.setsWord(summary.sets)}</Text>
          </View>
          <View>
            <Text style={styles.statValue}>{formatWhole(summary.volumeKg)}</Text>
            <Text style={styles.statLabel}>{t.visit.kgVolume}</Text>
          </View>
        </View>

        {tree.workout.notes ? <Text style={styles.notes}>{tree.workout.notes}</Text> : null}

        {tree.exercises.map((block) => {
          const done = block.sets.filter((s) => s.done);
          let working = 0;
          return (
            <View key={block.item.id} style={styles.card}>
              <View style={styles.cardTop}>
                <Text style={styles.exercise}>{exerciseName(block.exercise)}</Text>
                {bests.has(block.exercise.id) ? <Text style={styles.best}>{t.visit.newBest1Rm}</Text> : null}
              </View>
              {done.length === 0 ? <Text style={styles.noSets}>{t.visit.noSets}</Text> : null}
              {done.map((s) => (
                <View key={s.id} style={styles.setRow}>
                  <Text style={styles.setLabel}>{isWorkingSet(s) ? String(++working) : t.warmUpMark}</Text>
                  <Text style={styles.setValue}>
                    {block.exercise.kind === 'cardio' ? formatCardioSet(s, block.exercise.equipment) : formatSetKg(s, t.unit.kg)}
                  </Text>
                </View>
              ))}
              {block.item.notes ? <Text style={styles.notes}>{block.item.notes}</Text> : null}
            </View>
          );
        })}

        <Pressable onPress={repeat} style={styles.repeat} accessibilityRole="button">
          <Text style={styles.repeatText}>{t.visit.repeat}</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

/** "100 kg × 8", "BW × 10", "-20 kg × 8". */
function formatSetKg(s: Parameters<typeof formatSet>[0], kg: string): string {
  const text = formatSet(s);
  return s.weight_kg === null || s.weight_kg === undefined || !text.includes(' × ') ? text : text.replace(' × ', ` ${kg} × `);
}

function BackButton({ onBack, label }: { onBack: () => void; label: string }) {
  const t = useT();
  return (
    <Pressable onPress={onBack} style={styles.back} accessibilityRole="button" accessibilityLabel={t.visit.backToHistory}>
      <ChevronLeftIcon color={Colors.textMuted} size={16} />
      <Text style={Type.caption}>{label}</Text>
    </Pressable>
  );
}

function RenameInput({ value, onDone }: { value: string; onDone: (text: string) => void }) {
  const t = useT();
  const [text, setText] = useState(value);
  return (
    <TextInput
      value={text}
      onChangeText={setText}
      autoFocus
      selectTextOnFocus
      onSubmitEditing={() => onDone(text)}
      onBlur={() => onDone(text)}
      placeholder={t.workoutName}
      placeholderTextColor={Colors.textFaint}
      style={[styles.title, styles.input]}
      accessibilityLabel={t.visit.nameLabel}
      returnKeyType="done"
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  pad: { paddingHorizontal: Spacing.xl },
  header: { paddingHorizontal: Spacing.xl, paddingTop: Spacing.lg, paddingBottom: Spacing.sm, gap: 2 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 32, alignSelf: 'flex-start' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  title: { flex: 1, color: Colors.text, fontSize: 24, fontWeight: '700', fontFamily: Fonts.display },
  input: { borderBottomWidth: 1, borderBottomColor: Colors.accent, paddingVertical: 2 },
  more: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  menu: {
    alignSelf: 'flex-end',
    backgroundColor: Colors.surfaceRaised,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    borderRadius: Radius.sm,
    overflow: 'hidden',
    minWidth: 180,
  },
  menuItem: { paddingHorizontal: Spacing.lg, paddingVertical: 12 },
  menuText: { color: Colors.text, fontSize: 15, fontFamily: Fonts.text },
  danger: { color: '#F2785A' },
  body: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.xxl, gap: 10 },
  stats: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    padding: 14,
  },
  statValue: { color: Colors.text, fontSize: 18, fontWeight: '700', fontFamily: Fonts.display },
  statLabel: { color: Colors.textMuted, fontSize: 13, fontFamily: Fonts.text },
  card: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.sm,
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: 2,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 6, gap: Spacing.sm },
  exercise: { color: Colors.text, fontSize: 15, fontWeight: '700', fontFamily: Fonts.text, flexShrink: 1 },
  best: {
    color: Colors.onAccent,
    backgroundColor: Colors.accent,
    fontSize: 11,
    fontWeight: '600',
    borderRadius: 99,
    paddingHorizontal: 8,
    paddingVertical: 2,
    overflow: 'hidden',
    fontFamily: Fonts.text,
  },
  setRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderTopWidth: 1, borderTopColor: Colors.border },
  setLabel: { color: Colors.textMuted, fontSize: 14, fontFamily: Fonts.text },
  setValue: { color: Colors.text, fontSize: 14, fontWeight: '600', fontFamily: Fonts.text },
  noSets: { color: Colors.textFaint, fontSize: 13, fontFamily: Fonts.text },
  notes: { color: Colors.textSoft, fontSize: 13, fontStyle: 'italic', fontFamily: Fonts.text },
  empty: { ...Type.body, color: Colors.textMuted },
  repeat: {
    height: 44,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.xs,
  },
  repeatText: { color: Colors.text, fontSize: 15, fontWeight: '500', fontFamily: Fonts.text },
});
