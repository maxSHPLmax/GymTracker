/**
 * Exercises tab (mock v2/Library.html, screen 1): search, group chips, the library A to Z with
 * group, equipment and rest time; own exercises are tagged "mine", hidden built-in ones are dimmed.
 */
import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ChevronRightIcon } from '@/components/icons';
import { exerciseName, tr, useT } from '@/i18n';
import { Colors, Fonts, Radius, Spacing, Type } from '@/constants/theme';
import { DEFAULT_REST_S, formatRestChip } from '@/rest/rest';
import { useStoreQuery } from '@/store/context';

import { exerciseMeta, listExercises, type GroupFilter, type LibraryExercise } from './library';
import { GroupChips } from './parts';

export function libraryMeta(e: LibraryExercise): string {
  const base = exerciseMeta(e);
  // U9: cardio has no rest timer, so no rest time either.
  const tail = e.hidden_at ? tr().library.hidden : e.kind === 'cardio' ? '' : tr().library.rest(formatRestChip(e.rest_s ?? DEFAULT_REST_S));
  return [base, tail].filter(Boolean).join(' · ');
}

export function LibraryView({ onOpen, onNew }: { onOpen: (id: string) => void; onNew: () => void }) {
  const t = useT();
  const [text, setText] = useState('');
  const [group, setGroup] = useState<GroupFilter>('All');
  const list = useStoreQuery((s) => listExercises(s, { text, group, includeHidden: true }), `${text}|${group}`);
  const total = useStoreQuery((s) => listExercises(s, { includeHidden: true }).then((l) => l.length));

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <View>
            <Text style={Type.caption}>{total === undefined ? ' ' : t.nExercises(total)}</Text>
            <Text style={Type.title} accessibilityRole="header">
              {t.library.title}
            </Text>
          </View>
          <Pressable onPress={onNew} style={styles.new} accessibilityRole="button" accessibilityLabel={t.newExercise}>
            <Text style={styles.newText}>{t.plusNew}</Text>
          </Pressable>
        </View>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder={t.searchExercises}
          placeholderTextColor={Colors.textFaint}
          style={styles.search}
          accessibilityLabel={t.searchExercises}
          autoCorrect={false}
        />
        <GroupChips value={group} onChange={setGroup} />
      </View>
      <FlatList
        data={list ?? []}
        keyExtractor={(e) => e.id}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={list ? <Text style={styles.empty}>{t.library.empty}</Text> : undefined}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => onOpen(item.id)}
            style={[styles.row, item.hidden_at ? styles.hidden : null]}
            accessibilityRole="button"
            accessibilityLabel={`${exerciseName(item)}, ${libraryMeta(item)}${item.is_custom ? `, ${t.library.mine}` : ''}`}>
            <View style={styles.rowText}>
              <Text style={styles.name}>{exerciseName(item)}</Text>
              <Text style={styles.meta}>{libraryMeta(item)}</Text>
            </View>
            {item.is_custom ? (
              <Text style={styles.tag}>{t.library.mine}</Text>
            ) : item.hidden_at ? (
              <Text style={styles.tag}>{t.library.hidden}</Text>
            ) : (
              <ChevronRightIcon color={Colors.textFaint} />
            )}
          </Pressable>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  header: { paddingHorizontal: Spacing.xl, paddingTop: Spacing.xxl, paddingBottom: Spacing.sm, gap: Spacing.md },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  new: { paddingVertical: Spacing.sm, paddingLeft: Spacing.md },
  newText: { color: Colors.accent, fontSize: 15, fontWeight: '600', fontFamily: Fonts.text },
  search: {
    height: 40,
    borderRadius: Radius.sm,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: Spacing.md,
    color: Colors.text,
    fontSize: 14,
    fontFamily: Fonts.text,
  },
  list: { paddingHorizontal: Spacing.xl, paddingBottom: Spacing.xxl },
  empty: { ...Type.body, color: Colors.textMuted, paddingTop: Spacing.md },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: 12,
    paddingHorizontal: Spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  hidden: { opacity: 0.5 },
  rowText: { flexShrink: 1, gap: 2 },
  name: { color: Colors.text, fontWeight: '700', fontSize: 15, fontFamily: Fonts.text },
  meta: { color: Colors.textMuted, fontSize: 12, fontFamily: Fonts.text },
  tag: {
    color: Colors.textFaint,
    fontSize: 11,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 99,
    paddingHorizontal: 8,
    paddingVertical: 1,
    fontFamily: Fonts.text,
  },
});
