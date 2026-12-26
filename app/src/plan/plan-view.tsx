/** Plan tab (mock v2/Plan.html, screen A): Monday to Sunday, each a workout or a rest day. */
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ChevronRightIcon } from '@/components/icons';
import { useT, type Dict } from '@/i18n';
import { Colors, Fonts, Radius, Spacing, Type } from '@/constants/theme';
import { useStoreQuery } from '@/store/context';
import { getWeeklyGoal } from '@/workout/workouts';

import { PlanDaySummary, Weekday, weekPlan } from './plan';

function dayMeta(t: Dict, d: PlanDaySummary): string {
  const parts = [t.nExercises(d.exerciseNames.length), t.nSets(d.sets)];
  return (d.today ? [t.plan.today, ...parts] : parts).join(' · ');
}

export function PlanView({ onOpenDay }: { onOpenDay: (weekday: Weekday) => void }) {
  const t = useT();
  const week = useStoreQuery((s) => weekPlan(s));
  const goal = useStoreQuery((s) => getWeeklyGoal(s));
  const planned = week?.filter((d) => d.planned).length ?? 0;

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={Type.caption}>{t.plan.repeats}</Text>
          <Text style={Type.title} accessibilityRole="header">
            {t.plan.title}
          </Text>
        </View>
        <Text style={Type.section}>{goal ? `${t.plan.thisWeek} · ${t.plan.goal(goal)}` : t.plan.thisWeek}</Text>
        {week?.map((d) => {
          const rest = !d.planned;
          return (
            <Pressable
              key={d.weekday}
              onPress={() => onOpenDay(d.weekday)}
              style={[styles.day, d.today && styles.today]}
              accessibilityRole="button"
              accessibilityLabel={`${t.weekdaysShort[d.weekday - 1]}: ${rest ? t.plan.rest : d.name}`}>
              <Text style={[styles.dayLabel, d.today && styles.todayLabel]}>{t.weekdaysShort[d.weekday - 1]}</Text>
              <View style={styles.dayBody}>
                {rest ? (
                  <Text style={styles.rest}>{d.isRest ? t.plan.rest : t.plan.noExercises(d.name)}</Text>
                ) : (
                  <>
                    <Text style={styles.name}>{d.name}</Text>
                    <Text style={styles.meta}>{dayMeta(t, d)}</Text>
                  </>
                )}
              </View>
              <ChevronRightIcon color={Colors.textFaint} />
            </Pressable>
          );
        })}
        {week ? (
          <Text style={styles.note}>{t.plan.footer(planned)}</Text>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  content: { paddingHorizontal: Spacing.xl, paddingBottom: Spacing.xxl, gap: 10 },
  header: { paddingTop: Spacing.xxl, paddingBottom: Spacing.sm, gap: 2 },
  day: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    minHeight: 60,
    paddingVertical: 11,
    paddingHorizontal: 14,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
  },
  today: { borderColor: Colors.accent },
  dayLabel: { width: 40, color: Colors.textMuted, fontWeight: '600', fontSize: 14, fontFamily: Fonts.text },
  todayLabel: { color: Colors.accent },
  dayBody: { flex: 1, gap: 2 },
  name: { color: Colors.text, fontWeight: '600', fontSize: 15, fontFamily: Fonts.text },
  meta: { color: Colors.textMuted, fontSize: 12, fontFamily: Fonts.text },
  rest: { color: Colors.textFaint, fontWeight: '500', fontSize: 15, fontFamily: Fonts.text },
  note: { color: Colors.textMuted, fontSize: 13, textAlign: 'center', paddingTop: Spacing.sm, fontFamily: Fonts.text },
});
