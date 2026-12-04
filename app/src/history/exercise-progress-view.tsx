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
import { Colors, Fonts, Radius, Spacing, Type } from '@/constants/theme';
import { equipmentLabel } from '@/library/library';
import { useStoreQuery } from '@/store/context';
import { formatDay } from '@/workout/format';

import { Chart } from './chart';
import { exerciseHistory } from './history';
import { sessionsText } from './progress-view';
import {
  METRIC_LABELS,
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
  const dash = '—';
  const last = s.lastAt ? formatDay(s.lastAt) : dash;
  switch (s.mode) {
    case 'weight':
      return [
        { label: 'Best set', value: s.bestSet ? formatSet(s.bestSet) : dash },
        { label: 'Est. 1RM', value: s.oneRm !== null ? `${formatOneRm(s.oneRm)} kg` : dash },
        { label: 'Heaviest', value: s.bestWeight !== null ? `${formatKg(s.bestWeight)} kg` : dash },
      ];
    case 'assisted':
      return [
        { label: 'Best weight', value: s.bestWeight !== null ? `${formatKg(s.bestWeight)} kg` : dash },
        { label: 'Best reps', value: s.bestReps !== null ? String(s.bestReps) : dash },
        { label: 'Sessions', value: String(s.sessions) },
      ];
    case 'bodyweight':
      return [
        { label: 'Best reps', value: s.bestReps !== null ? String(s.bestReps) : dash },
        { label: 'Sessions', value: String(s.sessions) },
        { label: 'Last', value: last },
      ];
    case 'time':
      return [
        { label: 'Best time', value: s.bestDuration !== null ? formatSeconds(s.bestDuration) : dash },
        { label: 'Sessions', value: String(s.sessions) },
        { label: 'Last', value: last },
      ];
    case 'cardio':
      return [
        { label: 'Best distance', value: s.bestDistance !== null ? `${formatKm(s.bestDistance)} km` : dash },
        { label: 'Best km/h', value: s.bestSpeed !== null ? formatSpeed(s.bestSpeed) : dash },
        { label: 'Longest', value: s.longestTime !== null ? formatCardioTime(s.longestTime) : dash },
      ];
  }
}

/** U9: "30:00 · 5.2 km · 10.4 km/h · pace 5:46" for one cardio session (totals; best speed). */
export function cardioSessionText(st: SessionStats): string {
  const parts: string[] = [];
  if (st.totalTime !== null) parts.push(formatCardioTime(st.totalTime));
  if (st.distance !== null) parts.push(`${formatKm(st.distance)} km`);
  if (st.bestSpeed !== null) parts.push(`${formatSpeed(st.bestSpeed)} km/h`);
  const pace = paceFromSpeed(st.bestSpeed);
  if (pace !== null && st.distance !== null) parts.push(`pace ${formatPace(pace)}`);
  return parts.join(' · ') || '—';
}

function sessionValue(mode: ExerciseMode, st: SessionStats): string {
  if (mode === 'weight') return st.oneRm !== null ? `1RM ${formatOneRm(st.oneRm)}` : '';
  if (mode === 'assisted') return st.bestWeight !== null ? `Best ${formatKg(st.bestWeight)} kg` : '';
  if (mode === 'time') return st.bestDuration !== null ? `Best ${formatSeconds(st.bestDuration)}` : '';
  if (mode === 'cardio') return '';
  return st.bestReps !== null ? `Best ${st.bestReps} reps` : '';
}

interface Props {
  exerciseId: string;
  onBack: () => void;
  now?: () => Date;
}

export function ExerciseProgressView({ exerciseId, onBack, now = () => new Date() }: Props) {
  const data = useStoreQuery((s) => exerciseHistory(s, exerciseId), exerciseId);
  const [picked, setPicked] = useState<Metric | null>(null);
  const [range, setRange] = useState<Range>('3m');
  const [ranges, setRanges] = useState(false);

  const header = (title: string, sub?: string) => (
    <View style={styles.header}>
      <Pressable onPress={onBack} style={styles.back} accessibilityRole="button" accessibilityLabel="Back">
        <ChevronLeftIcon color={Colors.textSoft} />
      </Pressable>
      <View style={styles.headerText}>
        <Text style={styles.title} accessibilityRole="header" numberOfLines={1}>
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
        {header('Exercise')}
        <Text style={styles.empty}>This exercise is not available.</Text>
      </SafeAreaView>
    );
  }

  const { exercise, summary, sessions } = data;
  const mode = summary.mode;
  const metrics = metricsFor(mode);
  const metric = picked && metrics.includes(picked) ? picked : metrics[0];
  const points = inRange(seriesOf(sessions, metric, mode), range, now());
  const rangeLabel = RANGES.find((r) => r.key === range)!.label;
  const sub = [exercise.muscle_group, equipmentLabel(exercise.equipment), sessionsText(summary.sessions)].filter(Boolean).join(' · ');
  const describe = points.length
    ? points.length === 1
      ? `${METRIC_LABELS[metric]} ${formatMetric(metric, points[0].v)} in one session`
      : `${METRIC_LABELS[metric]} went from ${formatMetric(metric, points[0].v)} to ${formatMetric(metric, points[points.length - 1].v)} over ${points.length} sessions`
    : 'No sessions in this range';
  const recent = [...sessions].reverse().slice(0, RECENT);

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      {header(exercise.name, sub)}
      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.tiles}>
          {tiles(summary).map((t) => (
            <View key={t.label} style={styles.tile}>
              <Text style={styles.tileLabel}>{t.label}</Text>
              <Text style={styles.tileValue} numberOfLines={1} adjustsFontSizeToFit>
                {t.value}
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
              <Text style={[styles.chipText, m === metric && styles.chipTextOn]}>{METRIC_LABELS[m]}</Text>
            </Pressable>
          ))}
          <Pressable
            onPress={() => setRanges((r) => !r)}
            style={styles.range}
            accessibilityRole="button"
            accessibilityLabel={`Range: ${rangeLabel}`}>
            <Text style={styles.rangeText}>{rangeLabel}</Text>
          </Pressable>
        </View>
        {ranges ? (
          <View style={styles.chips}>
            {RANGES.map((r) => (
              <Pressable
                key={r.key}
                onPress={() => {
                  setRange(r.key);
                  setRanges(false);
                }}
                style={[styles.chip, r.key === range && styles.chipOn]}
                accessibilityRole="radio"
                accessibilityState={{ checked: r.key === range }}>
                <Text style={[styles.chipText, r.key === range && styles.chipTextOn]}>{r.label}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        {points.length ? (
          <Chart points={points} describe={describe} format={(v) => axisLabel(metric, v)} />
        ) : (
          <View style={styles.noChart}>
            <Text style={styles.noChartText}>No sessions in the last {rangeLabel.toLowerCase()}.</Text>
          </View>
        )}

        <Text style={[Type.section, styles.section]}>Recent sessions</Text>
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
  if (metric === 'volume' && Math.abs(v) >= 1000) return `${(Math.round(v / 100) / 10).toFixed(1)}k`;
  if (metric === 'bestReps') return String(Math.round(v));
  return String(Math.round(v * 10) / 10);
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
