/** Home tab (mock Main.dc.html), reduced to what U1 supplies, with today's plan (U6, mock v2/Plan.html screen C). */
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { confirm } from '@/components/confirm';
import { ChevronRightIcon, GearIcon, PlayIcon } from '@/components/icons';
import { Colors, Fonts, Radius, Spacing, Type } from '@/constants/theme';
import { openTodaysWorkout, planDoneToday, weekPlan } from '@/plan/plan';
import { notifyChange, useStore, useStoreQuery } from '@/store/context';

import { GoalSheet } from './goal-sheet';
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

export function HomeView({
  onOpenWorkout,
  onOpenVisit,
  onOpenAccount,
}: {
  onOpenWorkout: (workoutId: string) => void;
  /** U4: a recent visit opens its details. */
  onOpenVisit?: (workoutId: string) => void;
  /** U5: the gear opens Account and sync. */
  onOpenAccount?: () => void;
}) {
  const store = useStore();
  const data = useStoreQuery(async (s) => ({
    active: await activeWorkout(s),
    last: await lastFinishedWorkout(s),
    week: await weekSummary(s),
    recent: await recentVisits(s, 5),
    plan: await weekPlan(s),
    planDone: await planDoneToday(s),
  }));
  const now = useNow();
  const [goalSheet, setGoalSheet] = useState(false);

  const start = async () => {
    const w = await startWorkout(store);
    notifyChange();
    onOpenWorkout(w.id);
  };
  const openPlanned = async () => {
    const w = await openTodaysWorkout(store);
    if (!w) return;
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
  // Once today's plan is done, Home goes back to Start workout and Repeat last.
  const todayPlan = (!data?.planDone && data?.plan.find((d) => d.today && d.planned)) || null;
  const plannedDays = new Set(data?.plan.filter((d) => d.planned).map((d) => d.weekday - 1) ?? []);
  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.headerRow}>
          <View style={styles.header}>
            <Text style={Type.caption}>{homeDate(new Date(now))}</Text>
            <Text style={Type.title} accessibilityRole="header">
              Gym
            </Text>
          </View>
          {onOpenAccount ? (
            <Pressable onPress={onOpenAccount} style={styles.gear} accessibilityRole="button" accessibilityLabel="Account and sync">
              <GearIcon color={Colors.textMuted} />
            </Pressable>
          ) : null}
        </View>

        {active ? (
          <Pressable style={styles.primary} onPress={() => onOpenWorkout(active.id)} accessibilityRole="button">
            <PlayIcon color={Colors.onAccent} />
            <Text style={styles.primaryText} numberOfLines={1}>
              {active.status === 'ready'
                ? `Open ${active.name || DEFAULT_WORKOUT_NAME} · not started`
                : `Resume ${active.name || DEFAULT_WORKOUT_NAME} · ${formatClock(now - Date.parse(active.started_at))}`}
            </Text>
          </Pressable>
        ) : todayPlan ? (
          <>
            <View style={styles.planCard}>
              <Text style={Type.caption}>Today&apos;s plan</Text>
              <Text style={styles.planName}>{todayPlan.name}</Text>
              <Text style={styles.planExercises} numberOfLines={2}>
                {todayPlan.exerciseNames.join(', ')}
              </Text>
              <Text style={styles.planMeta}>
                {todayPlan.exerciseNames.length} {todayPlan.exerciseNames.length === 1 ? 'exercise' : 'exercises'} · {todayPlan.sets}{' '}
                {todayPlan.sets === 1 ? 'set' : 'sets'}
              </Text>
            </View>
            <Pressable style={styles.primary} onPress={openPlanned} accessibilityRole="button">
              <PlayIcon color={Colors.onAccent} />
              <Text style={styles.primaryText}>Open today&apos;s workout</Text>
            </Pressable>
            <Pressable style={styles.secondary} onPress={start} accessibilityRole="button">
              <Text style={styles.secondaryText}>Start an empty workout</Text>
              <ChevronRightIcon color={Colors.text} />
            </Pressable>
          </>
        ) : (
          <Pressable style={styles.primary} onPress={start} accessibilityRole="button">
            <PlayIcon color={Colors.onAccent} />
            <Text style={styles.primaryText}>Start workout</Text>
          </Pressable>
        )}

        {!active && !todayPlan && data?.last ? (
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
              <Pressable
                onPress={() => setGoalSheet(true)}
                style={styles.stat}
                accessibilityRole="button"
                accessibilityLabel={`${data.week.visits} of ${data.week.goal} visits this week. Change the weekly goal`}>
                <Text style={styles.statValue}>
                  {data.week.visits} / {data.week.goal}
                </Text>
                <Text style={styles.statLabel}>{data.week.goal === 1 ? 'visit' : 'visits'} ›</Text>
                <View style={styles.goalBar}>
                  {Array.from({ length: data.week.goal }, (_, i) => (
                    <View key={i} style={[styles.goalPart, i < data.week.visits && styles.goalPartOn]} />
                  ))}
                </View>
              </Pressable>
              <Stat value={formatDuration(data.week.timeMs)} label="in the gym" />
              <Stat value={String(data.week.sets)} label="sets" />
            </View>
            <View style={styles.days}>
              {data.week.days.map((d, i) => (
                <View key={i} style={styles.day}>
                  <Text style={styles.dayLabel}>{d.label}</Text>
                  <View
                    style={[
                      styles.dot,
                      d.visited ? styles.dotOn : d.today ? styles.dotToday : plannedDays.has(i) ? styles.dotPlanned : styles.dotOff,
                    ]}
                  />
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
                  onPress={onOpenVisit ? () => onOpenVisit(v.id) : undefined}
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
      {goalSheet ? <GoalSheet onClose={() => setGoalSheet(false)} /> : null}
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
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  header: { paddingTop: Spacing.xxl, gap: 2 },
  gear: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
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
  goalBar: { flexDirection: 'row', gap: 3, marginTop: 2 },
  goalPart: { flex: 1, height: 4, borderRadius: 2, backgroundColor: Colors.border },
  goalPartOn: { backgroundColor: Colors.accent },
  days: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4, paddingHorizontal: 2 },
  day: { alignItems: 'center', gap: 6 },
  dayLabel: { color: Colors.textMuted, fontSize: 12, fontFamily: Fonts.text },
  dot: { width: 10, height: 10, borderRadius: 5 },
  dotOn: { backgroundColor: Colors.accent },
  dotOff: { backgroundColor: '#2A2F37' },
  dotToday: { borderWidth: 2, borderColor: Colors.accent },
  dotPlanned: { borderWidth: 2, borderColor: Colors.textFaint },
  planCard: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    borderRadius: Radius.md,
    padding: 14,
    gap: 6,
  },
  planName: { color: Colors.text, fontSize: 18, fontWeight: '700', fontFamily: Fonts.text },
  planExercises: { color: Colors.textSoft, fontSize: 13, fontFamily: Fonts.text },
  planMeta: { color: Colors.textMuted, fontSize: 13, fontFamily: Fonts.text },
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
