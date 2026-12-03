/** Home tab (mock Main.dc.html), reduced to what U1 supplies. */
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { confirm } from '@/components/confirm';
import { ChevronRightIcon, PlayIcon } from '@/components/icons';
import { Colors, Fonts, Radius, Spacing, Type } from '@/constants/theme';
import { notifyChange, useStore, useStoreQuery } from '@/store/context';

import { formatClock, formatDay, formatDuration, formatShortDate, formatVolume } from './format';
import {
  DEFAULT_WORKOUT_NAME,
  activeWorkout,
  deleteWorkout,
  lastFinishedWorkout,
  recentVisits,
  repeatLastWorkout,
  startWorkout,
  weekSummary,
} from './workouts';

function homeDate(d: Date): string {
  const weekday = d.toLocaleDateString('en-GB', { weekday: 'long' });
  const dayMonth = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
  return `${weekday}, ${dayMonth}`;
}

function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

export function HomeView({ onOpenWorkout }: { onOpenWorkout: (workoutId: string) => void }) {
  const store = useStore();
  const data = useStoreQuery(async (s) => ({
    active: await activeWorkout(s),
    last: await lastFinishedWorkout(s),
    week: await weekSummary(s),
    recent: await recentVisits(s, 5),
  }));
  const now = useNow();

  const start = async () => {
    const w = await startWorkout(store);
    notifyChange();
    onOpenWorkout(w.id);
  };
  const repeat = async () => {
    const w = await repeatLastWorkout(store);
    if (!w) return;
    notifyChange();
    onOpenWorkout(w.id);
  };
  const remove = async (id: string, label: string) => {
    if (!(await confirm('Delete visit?', `${label} will be removed from your history.`, 'Delete', true))) return;
    await deleteWorkout(store, id);
    notifyChange();
  };

  const active = data?.active;
  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={Type.caption}>{homeDate(new Date(now))}</Text>
          <Text style={Type.title} accessibilityRole="header">
            Gym
          </Text>
        </View>

        {active ? (
          <Pressable style={styles.primary} onPress={() => onOpenWorkout(active.id)} accessibilityRole="button">
            <PlayIcon color={Colors.onAccent} />
            <Text style={styles.primaryText}>
              Resume {active.name || DEFAULT_WORKOUT_NAME} · {formatClock(now - Date.parse(active.started_at))}
            </Text>
          </Pressable>
        ) : (
          <Pressable style={styles.primary} onPress={start} accessibilityRole="button">
            <PlayIcon color={Colors.onAccent} />
            <Text style={styles.primaryText}>Start workout</Text>
          </Pressable>
        )}

        {!active && data?.last ? (
          <Pressable style={styles.secondary} onPress={repeat} accessibilityRole="button">
            <Text style={styles.secondaryText} numberOfLines={1}>
              Repeat last: {data.last.name || DEFAULT_WORKOUT_NAME} · {formatShortDate(data.last.started_at)}
            </Text>
            <ChevronRightIcon color={Colors.text} />
          </Pressable>
        ) : null}

        {data ? (
          <View style={styles.section}>
            <Text style={Type.section}>This week</Text>
            <View style={styles.stats}>
              <Stat value={String(data.week.visits)} label={`${data.week.visits === 1 ? 'visit' : 'visits'}, goal ${data.week.goal}`} />
              <Stat value={formatDuration(data.week.timeMs)} label="in the gym" />
              <Stat value={String(data.week.sets)} label="sets" />
            </View>
            <View style={styles.days}>
              {data.week.days.map((d, i) => (
                <View key={i} style={styles.day}>
                  <Text style={styles.dayLabel}>{d.label}</Text>
                  <View style={[styles.dot, d.visited ? styles.dotOn : d.today ? styles.dotToday : styles.dotOff]} />
                </View>
              ))}
            </View>
          </View>
        ) : null}

        {data ? (
          <View style={styles.section}>
            <Text style={Type.section}>Recent visits</Text>
            {data.recent.length === 0 ? (
              <Text style={styles.empty}>No visits yet. Start a workout to log your first one.</Text>
            ) : (
              data.recent.map((v) => (
                <Pressable
                  key={v.id}
                  style={styles.visit}
                  onLongPress={() => remove(v.id, `${v.name} on ${formatDay(v.started_at)}`)}
                  accessibilityHint="Long press to delete">
                  <View style={styles.visitTop}>
                    <Text style={styles.visitName}>{v.name}</Text>
                    <Text style={Type.caption}>{formatDay(v.started_at)}</Text>
                  </View>
                  {v.exerciseNames.length ? (
                    <Text style={styles.visitExercises} numberOfLines={2}>
                      {v.exerciseNames.join(', ')}
                    </Text>
                  ) : null}
                  <Text style={styles.visitMeta}>
                    {formatDuration(v.durationMs)} · {v.sets} {v.sets === 1 ? 'set' : 'sets'} · {formatVolume(v.volumeKg)}
                  </Text>
                </Pressable>
              ))
            )}
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  content: { paddingHorizontal: Spacing.xl, paddingBottom: Spacing.xxl, gap: Spacing.lg },
  header: { paddingTop: Spacing.xxl, gap: 2 },
  primary: {
    height: 64,
    borderRadius: Radius.lg,
    backgroundColor: Colors.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  primaryText: { color: Colors.onAccent, fontSize: 18, fontWeight: '700', fontFamily: Fonts.text },
  secondary: {
    height: 48,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    paddingHorizontal: Spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  secondaryText: { color: Colors.text, fontSize: 15, fontWeight: '500', flexShrink: 1, fontFamily: Fonts.text },
  section: { gap: 10 },
  stats: { flexDirection: 'row', gap: 10 },
  stat: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    padding: 14,
    gap: 4,
  },
  statValue: { color: Colors.text, fontSize: 26, fontWeight: '700', fontFamily: Fonts.display },
  statLabel: { color: Colors.textMuted, fontSize: 12, fontFamily: Fonts.text },
  days: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4, paddingHorizontal: 2 },
  day: { alignItems: 'center', gap: 6 },
  dayLabel: { color: Colors.textMuted, fontSize: 12, fontFamily: Fonts.text },
  dot: { width: 10, height: 10, borderRadius: 5 },
  dotOn: { backgroundColor: Colors.accent },
  dotOff: { backgroundColor: '#2A2F37' },
  dotToday: { borderWidth: 2, borderColor: Colors.accent },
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
  visitMeta: { color: Colors.textMuted, fontSize: 12, fontFamily: Fonts.text },
});
