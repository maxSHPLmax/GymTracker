/**
 * Rest time sheet (mock v2/RestTimer.html, screen D): the exercise's own rest time (presets and
 * ±15, saved at once, used in every workout and in the plan), the warm-up rest (U8, D35) and the
 * sound and vibration switches, which apply to all exercises.
 */
import { Modal, Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { exerciseName, useT } from '@/i18n';
import { Colors, Fonts, Radius, Spacing } from '@/constants/theme';
import { notifyChange, useStore, useStoreQuery } from '@/store/context';
import type { Exercise } from '@/workout/workouts';

import {
  ADJUST_S,
  DEFAULT_REST_S,
  MAX_REST_S,
  MIN_REST_S,
  REST_PRESETS_S,
  formatRestChip,
  getRestSwitches,
  getWarmUpRest,
  setExerciseRest,
  setRestSwitch,
  setWarmUpRest,
} from './rest';

function Stepper(p: { seconds: number; onChange: (s: number) => void; shorter: string; longer: string; valueLabel: string }) {
  const { seconds, onChange } = p;
  return (
    <View style={styles.stepper}>
      <Pressable
        onPress={() => onChange(seconds - ADJUST_S)}
        disabled={seconds <= MIN_REST_S}
        style={[styles.step, seconds <= MIN_REST_S && styles.disabled]}
        accessibilityRole="button"
        accessibilityLabel={p.shorter}>
        <Text style={styles.stepText}>−15</Text>
      </Pressable>
      <Text style={styles.value} accessibilityLabel={p.valueLabel}>
        {formatRestChip(seconds)}
      </Text>
      <Pressable
        onPress={() => onChange(seconds + ADJUST_S)}
        disabled={seconds >= MAX_REST_S}
        style={[styles.step, seconds >= MAX_REST_S && styles.disabled]}
        accessibilityRole="button"
        accessibilityLabel={p.longer}>
        <Text style={styles.stepText}>+15</Text>
      </Pressable>
    </View>
  );
}

export function RestSheet({ exercise, onClose }: { exercise: Pick<Exercise, 'id' | 'name' | 'rest_s'>; onClose: () => void }) {
  const store = useStore();
  const t = useT();
  const name = exerciseName(exercise);
  const current = useStoreQuery((s) => s.get<Exercise>('exercise', exercise.id, true), exercise.id);
  const switches = useStoreQuery((s) => getRestSwitches(s));
  const warmUp = useStoreQuery((s) => getWarmUpRest(s));
  const seconds = (current ?? exercise).rest_s ?? DEFAULT_REST_S;

  const setSeconds = async (value: number) => {
    await setExerciseRest(store, exercise.id, Math.min(MAX_REST_S, Math.max(MIN_REST_S, value)));
    notifyChange();
  };
  const setWarmUp = async (value: number) => {
    await setWarmUpRest(store, Math.min(MAX_REST_S, Math.max(MIN_REST_S, value)));
    notifyChange();
  };
  const toggle = async (which: 'sound' | 'vibrate', on: boolean) => {
    await setRestSwitch(store, which, on);
    notifyChange();
  };

  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.shade} onPress={onClose} accessibilityLabel={t.rest.closeSheet} />
      <View style={styles.sheet}>
        <View style={styles.grab} />
        <Text style={styles.title} accessibilityRole="header">
          {t.rest.sheetTitle(name)}
        </Text>
        <View style={styles.presets}>
          {REST_PRESETS_S.map((p) => (
            <Pressable
              key={p}
              onPress={() => setSeconds(p)}
              style={[styles.preset, p === seconds && styles.presetOn]}
              accessibilityRole="radio"
              accessibilityState={{ checked: p === seconds }}>
              <Text style={[styles.presetText, p === seconds && styles.presetTextOn]}>{formatRestChip(p)}</Text>
            </Pressable>
          ))}
        </View>
        <Stepper seconds={seconds} onChange={setSeconds} shorter={t.rest.shorter} longer={t.rest.longer} valueLabel={t.rest.value} />
        <Text style={styles.note}>
          {t.rest.note(name)}
        </Text>
        <Text style={styles.subtitle} accessibilityRole="header">
          {t.rest.warmUpTitle}
        </Text>
        {warmUp !== undefined && (
          <Stepper seconds={warmUp} onChange={setWarmUp} shorter={t.rest.warmUpShorter} longer={t.rest.warmUpLonger} valueLabel={t.rest.warmUpValue} />
        )}
        <Text style={styles.note}>{t.rest.warmUpNote}</Text>
        <View style={styles.switchRow}>
          <Text style={styles.switchText}>{t.rest.sound}</Text>
          <Switch
            value={switches?.sound ?? true}
            onValueChange={(v) => toggle('sound', v)}
            trackColor={{ true: Colors.accent, false: Colors.borderStrong }}
            accessibilityLabel={t.rest.sound}
          />
        </View>
        <View style={styles.switchRow}>
          <Text style={styles.switchText}>{t.rest.vibration}</Text>
          <Switch
            value={switches?.vibrate ?? true}
            onValueChange={(v) => toggle('vibrate', v)}
            trackColor={{ true: Colors.accent, false: Colors.borderStrong }}
            accessibilityLabel={t.rest.vibration}
          />
        </View>
        <Pressable onPress={onClose} style={styles.done} accessibilityRole="button">
          <Text style={styles.doneText}>{t.done}</Text>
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
  subtitle: { color: Colors.text, fontWeight: '600', fontSize: 15, fontFamily: Fonts.text, marginTop: 4 },
  presets: { flexDirection: 'row', gap: Spacing.sm },
  preset: {
    flex: 1,
    height: 48,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetOn: { backgroundColor: Colors.accent, borderColor: Colors.accent },
  presetText: { color: Colors.text, fontWeight: '600', fontSize: 15, fontFamily: Fonts.text },
  presetTextOn: { color: Colors.onAccent },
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
    height: 44,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: { color: Colors.text, fontWeight: '600', fontSize: 15, fontFamily: Fonts.text },
  disabled: { opacity: 0.35 },
  value: { color: Colors.text, fontSize: 28, fontWeight: '700', fontFamily: Fonts.display },
  note: { color: Colors.textMuted, fontSize: 13, fontFamily: Fonts.text },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 44 },
  switchText: { color: Colors.text, fontSize: 15, fontFamily: Fonts.text },
  done: { height: 52, borderRadius: Radius.lg, backgroundColor: Colors.accent, alignItems: 'center', justifyContent: 'center' },
  doneText: { color: Colors.onAccent, fontWeight: '700', fontSize: 17, fontFamily: Fonts.text },
});
