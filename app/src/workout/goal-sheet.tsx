/**
 * Weekly goal sheet (U10, mock v2/HomeTemplates.html screen 2): visits a week from 1 to 7 with −
 * and +. Each change is saved at once and syncs (D39).
 */
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { Colors, Fonts, Radius, Spacing } from '@/constants/theme';
import { notifyChange, useStore, useStoreQuery } from '@/store/context';

import { MAX_WEEKLY_GOAL, MIN_WEEKLY_GOAL, getWeeklyGoal, setWeeklyGoal } from './workouts';

export function GoalSheet({ onClose }: { onClose: () => void }) {
  const store = useStore();
  const goal = useStoreQuery((s) => getWeeklyGoal(s));

  const change = async (value: number) => {
    await setWeeklyGoal(store, value);
    notifyChange();
  };

  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.shade} onPress={onClose} accessibilityLabel="Close weekly goal" />
      <View style={styles.sheet}>
        <View style={styles.grab} />
        <Text style={styles.title} accessibilityRole="header">
          Weekly goal
        </Text>
        <Text style={styles.note}>Gym visits per week, Monday to Sunday.</Text>
        {goal !== undefined ? (
          <View style={styles.stepper}>
            <Pressable
              onPress={() => change(goal - 1)}
              disabled={goal <= MIN_WEEKLY_GOAL}
              style={[styles.step, goal <= MIN_WEEKLY_GOAL && styles.disabled]}
              accessibilityRole="button"
              accessibilityLabel="One visit fewer">
              <Text style={styles.stepText}>−</Text>
            </Pressable>
            <View>
              <Text style={styles.value} accessibilityLabel="Weekly goal">
                {goal}
              </Text>
              <Text style={styles.unit}>{goal === 1 ? 'visit a week' : 'visits a week'}</Text>
            </View>
            <Pressable
              onPress={() => change(goal + 1)}
              disabled={goal >= MAX_WEEKLY_GOAL}
              style={[styles.step, goal >= MAX_WEEKLY_GOAL && styles.disabled]}
              accessibilityRole="button"
              accessibilityLabel="One visit more">
              <Text style={styles.stepText}>+</Text>
            </Pressable>
          </View>
        ) : null}
        <Text style={styles.note}>From 1 to 7. The change counts from this week. The goal syncs to the web.</Text>
        <Pressable onPress={onClose} style={styles.done} accessibilityRole="button">
          <Text style={styles.doneText}>Done</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  shade: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)' },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: Colors.surfaceRaised,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingTop: Spacing.lg,
    paddingHorizontal: Spacing.xl,
    paddingBottom: 28,
    gap: 14,
  },
  grab: { width: 40, height: 4, borderRadius: 2, backgroundColor: Colors.borderStrong, alignSelf: 'center' },
  title: { color: Colors.text, fontWeight: '700', fontSize: 18, fontFamily: Fonts.text },
  note: { color: Colors.textMuted, fontSize: 13, fontFamily: Fonts.text },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    padding: Spacing.sm,
  },
  step: {
    width: 56,
    height: 48,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: { color: Colors.text, fontWeight: '600', fontSize: 22, fontFamily: Fonts.text },
  disabled: { opacity: 0.35 },
  value: { color: Colors.text, fontSize: 32, fontWeight: '700', textAlign: 'center', fontFamily: Fonts.display },
  unit: { color: Colors.textMuted, fontSize: 12, textAlign: 'center', fontFamily: Fonts.text },
  done: { height: 50, borderRadius: Radius.lg, backgroundColor: Colors.accent, alignItems: 'center', justifyContent: 'center' },
  doneText: { color: Colors.onAccent, fontWeight: '700', fontSize: 17, fontFamily: Fonts.text },
});
