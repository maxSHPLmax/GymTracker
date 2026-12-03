/**
 * History tab (mock v1/History.dc.html): month title with the visit count, a Monday-first month
 * calendar with the trained days filled, previous and next month, and the visits of the month with
 * a "New best" tag. Tapping a trained day opens its visit, or scrolls to the first of several.
 */
import { useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ChevronLeftIcon, ChevronRightIcon } from '@/components/icons';
import { Colors, Fonts, Radius, Spacing, Type } from '@/constants/theme';
import { useStoreQuery } from '@/store/context';
import { formatDay, formatDuration, formatVolume } from '@/workout/format';

import { monthHistory, type MonthVisit } from './history';

/** Leading blanks and day numbers of a month in a Monday-first grid. */
export function monthGrid(year: number, month: number): (number | null)[] {
  const first = new Date(year, month, 1);
  const blanks = (first.getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  return [...Array<null>(blanks).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
}

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export function HistoryView({ onOpenVisit, now = () => new Date() }: { onOpenVisit: (workoutId: string) => void; now?: () => Date }) {
  const [shown, setShown] = useState(() => {
    const d = now();
    return { year: d.getFullYear(), month: d.getMonth() };
  });
  const data = useStoreQuery((s) => monthHistory(s, shown.year, shown.month), `${shown.year}-${shown.month}`);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const offsets = useRef(new Map<string, number>());
  const listTop = useRef(0);

  const today = now();
  const isCurrent = shown.year === today.getFullYear() && shown.month === today.getMonth();
  const move = (delta: number) => {
    const d = new Date(shown.year, shown.month + delta, 1);
    offsets.current.clear();
    setShown({ year: d.getFullYear(), month: d.getMonth() });
  };
  const title = new Date(shown.year, shown.month, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  const ready = data && data.year === shown.year && data.month === shown.month ? data : null;
  const count = ready?.visits.length ?? 0;

  const openDay = (day: number) => {
    const ids = ready?.days.get(day);
    if (!ids?.length) return;
    if (ids.length === 1) return onOpenVisit(ids[0]);
    const y = offsets.current.get(ids[0]);
    if (y !== undefined) scroll.current?.scrollTo({ y: listTop.current + y - Spacing.sm, animated: true });
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScrollView ref={scroll} contentContainerStyle={styles.content}>
        <Text style={[Type.title, styles.title]} accessibilityRole="header">
          History
        </Text>
        <View style={styles.monthRow}>
          <Pressable onPress={() => move(-1)} style={styles.monthButton} accessibilityRole="button" accessibilityLabel="Previous month">
            <ChevronLeftIcon color={Colors.textSoft} size={18} />
          </Pressable>
          <Text style={styles.monthTitle}>
            {title} · {count} {count === 1 ? 'visit' : 'visits'}
          </Text>
          <Pressable
            onPress={() => move(1)}
            disabled={isCurrent}
            style={[styles.monthButton, isCurrent && styles.disabled]}
            accessibilityRole="button"
            accessibilityLabel="Next month"
            accessibilityState={{ disabled: isCurrent }}>
            <ChevronRightIcon color={Colors.textSoft} size={18} />
          </Pressable>
        </View>
        <View style={styles.grid}>
          {WEEKDAYS.map((d, i) => (
            <View key={`h${i}`} style={styles.cellBox}>
              <Text style={styles.weekday}>{d}</Text>
            </View>
          ))}
          {monthGrid(shown.year, shown.month).map((day, i) => {
            if (day === null) return <View key={`b${i}`} style={styles.cellBox} />;
            const trained = !!ready?.days.has(day);
            const isToday = isCurrent && day === today.getDate();
            return (
              <View key={`d${day}`} style={styles.cellBox}>
                <Pressable
                  onPress={() => openDay(day)}
                  disabled={!trained}
                  style={[styles.cell, trained ? styles.cellOn : styles.cellOff, isToday && !trained && styles.cellToday]}
                  accessibilityRole={trained ? 'button' : undefined}
                  accessibilityLabel={trained ? `${day} ${title}, trained` : undefined}>
                  <Text style={[styles.cellText, trained && styles.cellTextOn]}>{day}</Text>
                </Pressable>
              </View>
            );
          })}
        </View>

        <View style={styles.list} onLayout={(e) => (listTop.current = e.nativeEvent.layout.y)}>
          {ready && ready.visits.length === 0 ? (
            <Text style={styles.empty}>{isCurrent ? 'No visits this month yet.' : 'No visits in this month.'}</Text>
          ) : null}
          {ready?.visits.map((v) => (
            <View key={v.id} onLayout={(e) => offsets.current.set(v.id, e.nativeEvent.layout.y)}>
              <VisitCard visit={v} onPress={() => onOpenVisit(v.id)} />
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

export function VisitCard({ visit: v, onPress }: { visit: MonthVisit; onPress: () => void }) {
  return (
    <Pressable style={styles.visit} onPress={onPress} accessibilityRole="button" accessibilityLabel={`${v.name}, ${formatDay(v.started_at)}`}>
      <View style={styles.visitTop}>
        <Text style={styles.visitName}>{v.name}</Text>
        <Text style={Type.caption}>{formatDay(v.started_at)}</Text>
      </View>
      {v.exerciseNames.length ? (
        <Text style={styles.visitExercises} numberOfLines={2}>
          {v.exerciseNames.join(', ')}
        </Text>
      ) : null}
      <View style={styles.visitMeta}>
        <Text style={styles.meta}>{formatDuration(v.durationMs)}</Text>
        <Text style={styles.meta}>
          {v.sets} {v.sets === 1 ? 'set' : 'sets'}
        </Text>
        <Text style={styles.meta}>{formatVolume(v.volumeKg)}</Text>
        {v.newBest ? <Text style={styles.best}>New best</Text> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  content: { paddingHorizontal: Spacing.xl, paddingBottom: Spacing.xxl, gap: Spacing.md },
  title: { paddingTop: Spacing.xxl },
  monthRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  monthButton: {
    width: 40,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { opacity: 0.35 },
  monthTitle: { color: Colors.text, fontWeight: '600', fontSize: 15, fontFamily: Fonts.text },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -3 },
  cellBox: { width: `${100 / 7}%`, padding: 3 },
  weekday: { color: Colors.textFaint, fontSize: 11, textAlign: 'center', fontFamily: Fonts.text },
  cell: { height: 34, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  cellOn: { backgroundColor: Colors.accent },
  cellOff: { backgroundColor: Colors.surface },
  cellToday: { borderWidth: 1, borderColor: Colors.accent },
  cellText: { color: Colors.textMuted, fontSize: 13, fontFamily: Fonts.text },
  cellTextOn: { color: Colors.onAccent, fontWeight: '700' },
  list: { gap: 10, paddingTop: Spacing.xs },
  empty: { ...Type.body, color: Colors.textMuted },
  visit: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingVertical: 14,
    paddingHorizontal: Spacing.lg,
    gap: 6,
  },
  visitTop: { flexDirection: 'row', justifyContent: 'space-between' },
  visitName: { color: Colors.text, fontWeight: '600', fontSize: 15, fontFamily: Fonts.text },
  visitExercises: { color: Colors.textSoft, fontSize: 13, fontFamily: Fonts.text },
  visitMeta: { flexDirection: 'row', gap: 14 },
  meta: { color: Colors.textMuted, fontSize: 12, fontFamily: Fonts.text },
  best: { color: Colors.accent, fontSize: 12, fontWeight: '600', fontFamily: Fonts.text },
});
