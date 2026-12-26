/**
 * Exercise page (mock v1/Progress.dc.html): three numbers, a chart with its views and a range
 * switch (3 months by default), and the recent sessions. What is shown depends on how the exercise
 * is measured: weight (1RM, volume, best weight), assisted (best weight, best reps), body weight
 * (best reps) or time (best time).
 */
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { formatCardioTime, formatKm, formatPace, formatSpeed, paceFromSpeed } from '@/cardio/cardio';
import { ChevronLeftIcon } from '@/components/icons';
import { decimal, exerciseName, groupName, tr, useT } from '@/i18n';
import { Colors, Fonts, Radius, Spacing, Type } from '@/constants/theme';
import { equipmentLabel } from '@/library/library';
import { useStoreQuery } from '@/store/context';
import { formatDay } from '@/workout/format';

import { Chart } from './chart';
import { exerciseHistory } from './history';
import { sessionsText } from './progress-view';
import {
  RANGES,
  formatKg,
  formatMetric,
  formatOneRm,
  formatSeconds,
  formatSet,
  inRange,
  isWorkingSet,
  metricsFor,
  seriesOf,
  sessionStats,
  type ExerciseMode,
  type ExerciseSummary,
  type Metric,
  type Range,
  type SessionStats,
} from './stats';

const RECENT = 10;

function tiles(s: ExerciseSummary): { label: string; value: string }[] {
  const t = tr().progress;
  const { metrics, unit } = tr();
  const dash = '—';
  const last = s.lastAt ? formatDay(s.lastAt) : dash;
  switch (s.mode) {
    case 'weight':
      return [
        { label: t.bestSet, value: s.bestSet ? formatSet(s.bestSet) : dash },
        { label: metrics.oneRm, value: s.oneRm !== null ? `${formatOneRm(s.oneRm)} ${unit.kg}` : dash },
        { label: t.heaviest, value: s.bestWeight !== null ? `${formatKg(s.bestWeight)} ${unit.kg}` : dash },
      ];
    case 'assisted':
      return [
        { label: metrics.bestWeight, value: s.bestWeight !== null ? `${formatKg(s.bestWeight)} ${unit.kg}` : dash },
        { label: metrics.bestReps, value: s.bestReps !== null ? String(s.bestReps) : dash },
        { label: t.sessions, value: String(s.sessions) },
      ];
    case 'bodyweight':
      return [
        { label: metrics.bestReps, value: s.bestReps !== null ? String(s.bestReps) : dash },
        { label: t.sessions, value: String(s.sessions) },
        { label: t.last, value: last },
      ];
    case 'time':
      return [
        { label: t.bestTime, value: s.bestDuration !== null ? formatSeconds(s.bestDuration) : dash },
        { label: t.sessions, value: String(s.sessions) },
        { label: t.last, value: last },
      ];
    case 'cardio':
      return [
        { label: t.bestDistance, value: s.bestDistance !== null ? `${formatKm(s.bestDistance)} ${unit.km}` : dash },
        { label: t.bestKmh, value: s.bestSpeed !== null ? formatSpeed(s.bestSpeed) : dash },
        { label: t.longest, value: s.longestTime !== null ? formatCardioTime(s.longestTime) : dash },
      ];
  }
}

/** U9: "30:00 · 5.2 km · 10.4 km/h · pace 5:46" for one cardio session (totals; best speed). */
export function cardioSessionText(st: SessionStats): string {
  const parts: string[] = [];
  if (st.totalTime !== null) parts.push(formatCardioTime(st.totalTime));
  if (st.distance !== null) parts.push(`${formatKm(st.distance)} ${tr().unit.km}`);
  if (st.bestSpeed !== null) parts.push(`${formatSpeed(st.bestSpeed)} ${tr().unit.kmh}`);
  const pace = paceFromSpeed(st.bestSpeed);
  if (pace !== null && st.distance !== null) parts.push(tr().cardio.pace(formatPace(pace)));
  return parts.join(' · ') || '—';
}

function sessionValue(mode: ExerciseMode, st: SessionStats): string {
  const t = tr();
  if (mode === 'weight') return st.oneRm !== null ? t.progress.oneRm(formatOneRm(st.oneRm)) : '';
  if (mode === 'assisted') return st.bestWeight !== null ? t.progress.best(`${formatKg(st.bestWeight)} ${t.unit.kg}`) : '';
  if (mode === 'time') return st.bestDuration !== null ? t.progress.best(formatSeconds(st.bestDuration)) : '';
  if (mode === 'cardio') return '';
  return st.bestReps !== null ? t.progress.best(t.nReps(st.bestReps)) : '';
}

interface Props {
  exerciseId: string;
  onBack: () => void;
  now?: () => Date;
}

export function ExerciseProgressView({ exerciseId, onBack, now = () => new Date() }: Props) {
  const t = useT();
  const data = useStoreQuery((s) => exerciseHistory(s, exerciseId), exerciseId);
  const [picked, setPicked] = useState<Metric | null>(null);
  const [range, setRange] = useState<Range>('3m');
  const [ranges, setRanges] = useState(false);

  const header = (title: string, sub?: string) => (
    <View style={styles.header}>
      <Pressable onPress={onBack} style={styles.back} accessibilityRole="button" accessibilityLabel={t.back}>
        <ChevronLeftIcon color={Colors.textSoft} />
      </Pressable>
      <View style={styles.headerText}>
        <Text style={styles.title} accessibilityRole="header" numberOfLines={2}>
          {title}
        </Text>
        {sub ? <Text style={Type.caption}>{sub}</Text> : null}
      </View>
    </View>
  );

  if (data === undefined) return <SafeAreaView style={styles.screen} edges={['top']} />;
  if (data === null) {
    return (
      <SafeAreaView style={styles.screen} edges={['top']}>
        {header(t.library.exercise)}
        <Text style={styles.empty}>{t.progress.notAvailable}</Text>
      </SafeAreaView>
    );
  }

  const { exercise, summary, sessions } = data;
  const mode = summary.mode;
  const metrics = metricsFor(mode);
  const metric = picked && metrics.includes(picked) ? picked : metrics[0];
  const points = inRange(seriesOf(sessions, metric, mode), range, now());
  const rangeLabel = t.ranges[range];
  const sub = [groupName(exercise.muscle_group), equipmentLabel(exercise.equipment), sessionsText(summary.sessions)].filter(Boolean).join(' · ');
  const describe = points.length
    ? points.length === 1
      ? t.progress.oneSession(t.metrics[metric], formatMetric(metric, points[0].v))
      : t.progress.wentFrom(t.metrics[metric], formatMetric(metric, points[0].v), formatMetric(metric, points[points.length - 1].v), points.length)
    : t.progress.noneInRange;
  const recent = [...sessions].reverse().slice(0, RECENT);

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      {header(exerciseName(exercise), sub)}
      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.tiles}>
          {tiles(summary).map((x) => (
            <View key={x.label} style={styles.tile}>
              <Text style={styles.tileLabel}>{x.label}</Text>
              <Text style={styles.tileValue} numberOfLines={1} adjustsFontSizeToFit>
                {x.value}
              </Text>
            </View>
          ))}
        </View>

        <View style={styles.chips}>
          {metrics.map((m) => (
            <Pressable
              key={m}
              onPress={() => setPicked(m)}
              style={[styles.chip, m === metric && styles.chipOn]}
              accessibilityRole="radio"
              accessibilityState={{ checked: m === metric }}>
              <Text style={[styles.chipText, m === metric && styles.chipTextOn]}>{t.metrics[m]}</Text>
            </Pressable>
          ))}
          <Pressable
            onPress={() => setRanges((r) => !r)}
            style={styles.range}
            accessibilityRole="button"
            accessibilityLabel={t.progress.range(rangeLabel)}>
            <Text style={styles.rangeText}>{rangeLabel}</Text>
          </Pressable>
        </View>
        {ranges ? (
          <View style={styles.chips}>
            {RANGES.map((r) => (
              <Pressable
                key={r}
                onPress={() => {
                  setRange(r);
                  setRanges(false);
                }}
                style={[styles.chip, r === range && styles.chipOn]}
                accessibilityRole="radio"
                accessibilityState={{ checked: r === range }}>
                <Text style={[styles.chipText, r === range && styles.chipTextOn]}>{t.ranges[r]}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        {points.length ? (
          <Chart points={points} describe={describe} format={(v) => axisLabel(metric, v)} />
        ) : (
          <View style={styles.noChart}>
            <Text style={styles.noChartText}>{t.noSessions[range]}</Text>
          </View>
        )}

        <Text style={[Type.section, styles.section]}>{t.progress.recent}</Text>
        {recent.map((x) => {
          const st = sessionStats(x.sets, mode);
          return (
            <View key={x.workoutId} style={styles.session}>
              <View style={styles.sessionText}>
                <Text style={styles.sessionDate}>{formatDay(x.startedAt)}</Text>
                <Text style={styles.sessionSets}>
                  {mode === 'cardio' ? cardioSessionText(st) : x.sets.filter(isWorkingSet).map(formatSet).join(', ')}
                </Text>
              </View>
              <Text style={styles.sessionValue}>{sessionValue(mode, st)}</Text>
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

/** Short axis labels: "88", "92.5", "6.1k", "1:15". */
export function axisLabel(metric: Metric, v: number): string {
  if (metric === 'bestDuration') return formatSeconds(v);
  if (metric === 'totalTime') return formatCardioTime(v);
  if (metric === 'distance') return formatKm(v);
  if (metric === 'volume' && Math.abs(v) >= 1000) return `${decimal((Math.round(v / 100) / 10).toFixed(1))}${tr().progress.thousand}`;
  if (metric === 'bestReps') return String(Math.round(v));
  return decimal(String(Math.round(v * 10) / 10));
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingHorizontal: Spacing.lg, paddingTop: Spacing.lg, paddingBottom: Spacing.sm },
  back: { width: 44, height: 44, borderRadius: Radius.sm, backgroundColor: Colors.surface, alignItems: 'center', justifyContent: 'center' },
  headerText: { flexShrink: 1 },
  title: { color: Colors.text, fontSize: 22, fontWeight: '700', fontFamily: Fonts.display },
  empty: { ...Type.body, color: Colors.textMuted, paddingHorizontal: Spacing.xl },
  body: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.xxl, gap: 14 },
  tiles: { flexDirection: 'row', gap: 10 },
  tile: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    padding: Spacing.md,
    gap: 4,
  },
  tileLabel: { color: Colors.textMuted, fontSize: 12, fontFamily: Fonts.text },
  tileValue: { color: Colors.text, fontSize: 20, fontWeight: '700', fontFamily: Fonts.display },
  chips: { flexDirection: 'row', gap: Spacing.sm, flexWrap: 'wrap', alignItems: 'center' },
  chip: {
    height: 32,
    paddingHorizontal: Spacing.md,
    borderRadius: 16,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: Colors.accent, borderColor: Colors.accent },
  chipText: { color: Colors.textSoft, fontSize: 13, fontFamily: Fonts.text },
  chipTextOn: { color: Colors.onAccent, fontWeight: '600' },
  range: { marginLeft: 'auto', height: 32, paddingHorizontal: 10, justifyContent: 'center' },
  rangeText: { color: Colors.textMuted, fontSize: 13, fontFamily: Fonts.text, textDecorationLine: 'underline' },
  noChart: {
    height: 120,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noChartText: { color: Colors.textMuted, fontSize: 13, fontFamily: Fonts.text },
  section: { marginTop: Spacing.xs },
  session: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#1F242B',
    gap: Spacing.md,
  },
  sessionText: { flexShrink: 1, gap: 2 },
  sessionDate: { color: Colors.text, fontWeight: '600', fontSize: 15, fontFamily: Fonts.text },
  sessionSets: { color: Colors.textSoft, fontSize: 13, fontFamily: Fonts.text },
  sessionValue: { color: Colors.textMuted, fontSize: 13, fontFamily: Fonts.text },
});
