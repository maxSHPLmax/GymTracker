/**
 * Add exercise picker (mock v1/Library.dc.html, D15): search, group chips, "Recent" (exercises of
 * the latest visits), "All · A to Z", checkboxes and "Add n exercises", which adds them in the order
 * they were ticked. "New" opens the exercise form; the new exercise comes back ticked. Hidden
 * exercises are left out. Used for a workout (U1) and for a day of the plan (U6).
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, SectionList, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CheckIcon, ChevronLeftIcon } from '@/components/icons';
import { exerciseName, tr, useT } from '@/i18n';
import { Colors, Fonts, Radius, Spacing, Type } from '@/constants/theme';
import { notifyChange, useStoreQuery } from '@/store/context';

import {
  addInOrder,
  exerciseMeta,
  initials,
  listExercises,
  recentExercises,
  toggleSelection,
  type GroupFilter,
  type LibraryExercise,
} from './library';
import { GroupChips, takePendingPick } from './parts';

export interface PickerViewProps {
  /** Adds one exercise where it belongs (workout or plan day). */
  onPick: (exerciseId: string) => Promise<unknown>;
  onClose: () => void;
  onNew: () => void;
  /** The visit being edited, left out of "Recent". */
  workoutId?: string;
}

export function addButtonText(n: number): string {
  if (n === 0) return tr().library.choose;
  return tr().library.add(n);
}

export function PickerView({ onPick, onClose, onNew, workoutId }: PickerViewProps) {
  const t = useT();
  const [text, setText] = useState('');
  const [group, setGroup] = useState<GroupFilter>('All');
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const all = useStoreQuery((s) => listExercises(s, { text, group }), `${text}|${group}`);
  const recent = useStoreQuery((s) => recentExercises(s, 5, workoutId), workoutId ?? '');

  useFocusEffect(
    useCallback(() => {
      const created = takePendingPick();
      if (created) setSelected((sel) => (sel.includes(created) ? sel : [...sel, created]));
    }, []),
  );

  const filtering = text.trim() !== '' || group !== 'All';
  const sections = [
    ...(!filtering && recent?.length ? [{ key: 'recent', title: t.library.recent, data: recent }] : []),
    { key: 'all', title: t.library.all, data: all ?? [] },
  ];

  const add = async () => {
    if (!selected.length || busy) return;
    setBusy(true);
    try {
      await addInOrder(selected, onPick);
      notifyChange();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.header}>
        <Pressable onPress={onClose} style={styles.back} accessibilityRole="button" accessibilityLabel={t.back}>
          <ChevronLeftIcon color={Colors.textSoft} />
        </Pressable>
        <Text style={styles.title} accessibilityRole="header">
          {t.library.addTitle}
        </Text>
        <Pressable onPress={onNew} style={styles.newButton} accessibilityRole="button" accessibilityLabel={t.newExercise}>
          <Text style={styles.newText}>{t.plusNew}</Text>
        </Pressable>
      </View>
      <View style={styles.filters}>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder={t.searchExercises}
          placeholderTextColor={Colors.textMuted}
          style={styles.search}
          accessibilityLabel={t.searchExercises}
          autoCorrect={false}
          returnKeyType="search"
        />
        <GroupChips value={group} onChange={setGroup} />
      </View>
      <SectionList
        sections={sections}
        keyExtractor={(e, i) => `${e.id}-${i}`}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.list}
        stickySectionHeadersEnabled={false}
        renderSectionHeader={({ section }) => <Text style={styles.section}>{section.title}</Text>}
        renderItem={({ item }) => (
          <PickRow
            exercise={item}
            order={selected.indexOf(item.id)}
            onToggle={() => setSelected((sel) => toggleSelection(sel, item.id))}
          />
        )}
        renderSectionFooter={({ section }) =>
          section.key !== 'recent' && !section.data.length && all ? <Text style={styles.empty}>{t.library.pickerEmpty}</Text> : null
        }
      />
      <View style={styles.footer}>
        <Pressable
          onPress={add}
          disabled={!selected.length || busy}
          style={[styles.addButton, !selected.length && styles.addDisabled]}
          accessibilityRole="button"
          accessibilityState={{ disabled: !selected.length || busy }}>
          <Text style={styles.addText}>{addButtonText(selected.length)}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

function PickRow({ exercise, order, onToggle }: { exercise: LibraryExercise; order: number; onToggle: () => void }) {
  const t = useT();
  const name = exerciseName(exercise);
  const on = order >= 0;
  const meta = exerciseMeta(exercise) + (exercise.is_custom ? ` · ${t.library.mine}` : '');
  return (
    <Pressable
      onPress={onToggle}
      style={styles.row}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      accessibilityLabel={name}>
      <View style={styles.badge}>
        <Text style={styles.badgeText}>{initials(name)}</Text>
      </View>
      <View style={styles.rowText}>
        <Text style={styles.name}>{name}</Text>
        {meta ? <Text style={styles.meta}>{meta}</Text> : null}
      </View>
      <View style={[styles.box, on ? styles.boxOn : styles.boxOff]}>{on ? <CheckIcon color={Colors.onAccent} size={16} /> : null}</View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingHorizontal: Spacing.lg, paddingTop: Spacing.lg, paddingBottom: Spacing.sm },
  back: { width: 44, height: 44, borderRadius: Radius.sm, backgroundColor: Colors.surface, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, color: Colors.text, fontSize: 22, fontWeight: '700', fontFamily: Fonts.display },
  newButton: { height: 40, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1, borderColor: Colors.borderStrong, justifyContent: 'center' },
  newText: { color: Colors.accent, fontWeight: '600', fontSize: 14, fontFamily: Fonts.text },
  filters: { paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm, gap: Spacing.md },
  search: {
    height: 48,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    color: Colors.text,
    paddingHorizontal: 14,
    fontSize: 15,
    fontFamily: Fonts.text,
  },
  list: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.lg },
  section: { ...Type.section, fontSize: 12, marginTop: 14, marginBottom: 6 },
  empty: { ...Type.body, color: Colors.textMuted, paddingTop: Spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, minHeight: 60, borderBottomWidth: 1, borderBottomColor: '#1F242B' },
  badge: { width: 40, height: 40, borderRadius: 10, backgroundColor: Colors.surfaceRaised, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: Colors.accent, fontWeight: '700', fontSize: 14, fontFamily: Fonts.text },
  rowText: { flex: 1, gap: 2 },
  name: { color: Colors.text, fontWeight: '600', fontSize: 15, fontFamily: Fonts.text },
  meta: { color: Colors.textMuted, fontSize: 12, fontFamily: Fonts.text },
  box: { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: Colors.accent },
  boxOff: { borderWidth: 2, borderColor: Colors.borderStrong },
  footer: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.md, paddingBottom: Spacing.xl, borderTopWidth: 1, borderTopColor: Colors.border },
  addButton: { height: 52, borderRadius: Radius.md, backgroundColor: Colors.accent, alignItems: 'center', justifyContent: 'center' },
  addDisabled: { opacity: 0.4 },
  addText: { color: Colors.onAccent, fontWeight: '700', fontSize: 16, fontFamily: Fonts.text },
});
