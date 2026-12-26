/**
 * Progress tab (mock v2/HistoryDetails.html, screen 2): the exercises you have trained, newest
 * first, with a search box and each exercise's headline number. Tapping one opens its page.
 */
import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { formatCardioTime, formatKm } from '@/cardio/cardio';
import { exerciseName, groupName, tr, useT } from '@/i18n';
import { Colors, Fonts, Radius, Spacing, Type } from '@/constants/theme';
import { useStoreQuery } from '@/store/context';

import { trainedExercises } from './history';
import { formatKg, formatOneRm, formatSeconds, type ExerciseSummary } from './stats';

/** The number on the right of a list row and its caption. */
export function headline(s: ExerciseSummary): { value: string; caption: string } {
  const t = tr().progress;
  if (s.mode === 'cardio') {
    if (s.bestDistance !== null) return { value: formatKm(s.bestDistance), caption: t.bestKm };
    if (s.longestTime !== null) return { value: formatCardioTime(s.longestTime), caption: t.longest };
    return { value: '—', caption: '' };
  }
  if (s.mode === 'time' && s.bestDuration !== null) return { value: formatSeconds(s.bestDuration), caption: t.bestTime };
  if (s.mode === 'weight' && s.oneRm !== null) return { value: formatOneRm(s.oneRm), caption: t.est1RmKg };
  if (s.mode === 'assisted' && s.bestWeight !== null) return { value: formatKg(s.bestWeight), caption: t.bestKgAssist };
  if (s.bestReps !== null) return { value: String(s.bestReps), caption: t.bestRepsBw };
  return { value: '—', caption: '' };
}

export function sessionsText(n: number): string {
  return tr().nSessions(n);
}

export function ProgressView({ onOpenExercise }: { onOpenExercise: (exerciseId: string) => void }) {
  const t = useT();
  const [search, setSearch] = useState('');
  const list = useStoreQuery((s) => trainedExercises(s, search), search);

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.header}>
        <Text style={Type.caption}>{t.progress.caption}</Text>
        <Text style={Type.title} accessibilityRole="header">
          {t.progress.title}
        </Text>
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder={t.searchExercises}
          placeholderTextColor={Colors.textFaint}
          style={styles.search}
          accessibilityLabel={t.searchExercises}
          autoCorrect={false}
        />
      </View>
      <FlatList
        data={list ?? []}
        keyExtractor={(x) => x.exercise.id}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          list ? (
            <Text style={styles.empty}>
              {search.trim() ? t.progress.noMatch : t.progress.empty}
            </Text>
          ) : undefined
        }
        renderItem={({ item }) => {
          const h = headline(item.summary);
          return (
            <Pressable style={styles.row} onPress={() => onOpenExercise(item.exercise.id)} accessibilityRole="button">
              <View style={styles.rowText}>
                <Text style={styles.name}>{exerciseName(item.exercise)}</Text>
                <Text style={styles.sub}>
                  {[groupName(item.exercise.muscle_group), sessionsText(item.summary.sessions)].filter(Boolean).join(' · ')}
                </Text>
              </View>
              <View style={styles.value}>
                <Text style={styles.valueText}>{h.value}</Text>
                <Text style={styles.sub}>{h.caption}</Text>
              </View>
            </Pressable>
          );
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  header: { paddingHorizontal: Spacing.xl, paddingTop: Spacing.xxl, paddingBottom: Spacing.sm, gap: 2 },
  search: {
    marginTop: Spacing.md,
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
  list: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.xxl, gap: 10 },
  empty: { ...Type.body, color: Colors.textMuted, paddingHorizontal: Spacing.xs },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.sm,
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: Spacing.md,
  },
  rowText: { flexShrink: 1, gap: 2 },
  name: { color: Colors.text, fontWeight: '700', fontSize: 15, fontFamily: Fonts.text },
  sub: { color: Colors.textMuted, fontSize: 13, fontFamily: Fonts.text },
  value: { alignItems: 'flex-end', gap: 2 },
  valueText: { color: Colors.text, fontWeight: '700', fontSize: 16, fontFamily: Fonts.display },
});
