/**
 * Rest bar at the bottom of the workout screen (mock v2/RestTimer.html): screen A while resting
 * (time left, bar of time used, −15, +15, Skip) and screen B when the rest is over (green, names the
 * next set, counts the extra time, Dismiss). Plays the end alert when the rest runs out on screen,
 * not again on return to the app after the Android notification rang.
 */
import { useEffect, useRef } from 'react';
import { AppState, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { Colors, Fonts, Radius, Spacing } from '@/constants/theme';

import { playRestEnd } from './alert';
import {
  NextSet,
  RestState,
  RestSwitches,
  formatRest,
  formatRestChip,
  isOver,
  overtimeMs,
  progress,
  remainingMs,
  shouldPlayInApp,
} from './rest';

export interface RestBarProps {
  state: RestState;
  now: number;
  next: NextSet | null;
  switches: RestSwitches;
  alertsOff: boolean;
  onAdjust: (sign: 1 | -1) => void;
  onSkip: () => void;
  onDismiss: () => void;
}

export function RestBar({ state, now, next, switches, alertsOff, onAdjust, onSkip, onDismiss }: RestBarProps) {
  const over = isOver(state, now);
  const wasOver = useRef(over);

  useEffect(() => {
    if (over && !wasOver.current && shouldPlayInApp(state, Date.now(), Platform.OS === 'web', AppState.currentState === 'active')) {
      playRestEnd(switches);
    }
    wasOver.current = over;
  }, [over, switches, state]);

  const left = remainingMs(state, now);
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const before = document.title;
    document.title = over ? 'Rest over · GymTracker' : `${formatRest(left)} rest · GymTracker`;
    return () => {
      document.title = before;
    };
  }, [over, left]);

  if (over) {
    return (
      <View style={[styles.bar, styles.over]} accessibilityLiveRegion="polite">
        <Text style={[styles.label, styles.overLabel]}>
          Rest over · {formatRestChip(Math.round(state.totalMs / 1000))} done
        </Text>
        <Text style={[styles.time, styles.overText]} numberOfLines={1} accessibilityLabel="Rest over">
          {next ? `Go: ${next.exerciseName} ${next.label}` : 'Rest over'}
        </Text>
        <View style={styles.row}>
          <Text style={[styles.extra, styles.overText]} accessibilityLabel="Extra rest time">
            +{formatRest(overtimeMs(state, now))}
          </Text>
          <Pressable onPress={onDismiss} style={[styles.button, styles.overButton, styles.wide]} accessibilityRole="button">
            <Text style={[styles.buttonText, styles.overText]}>Dismiss</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.bar}>
      <View style={styles.row}>
        <View style={styles.texts}>
          <Text style={styles.label} numberOfLines={1}>
            Rest · after {state.exerciseName} {state.setLabel}
          </Text>
          <Text style={styles.time} accessibilityLabel="Rest time left">
            {formatRest(left)}
          </Text>
        </View>
        <View style={styles.buttons}>
          <Pressable onPress={() => onAdjust(-1)} style={styles.button} accessibilityRole="button" accessibilityLabel="15 seconds less">
            <Text style={styles.buttonText}>−15</Text>
          </Pressable>
          <Pressable onPress={() => onAdjust(1)} style={styles.button} accessibilityRole="button" accessibilityLabel="15 seconds more">
            <Text style={styles.buttonText}>+15</Text>
          </Pressable>
          <Pressable onPress={onSkip} style={[styles.button, styles.skip]} accessibilityRole="button">
            <Text style={[styles.buttonText, styles.skipText]}>Skip</Text>
          </Pressable>
        </View>
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${Math.round(progress(state, now) * 100)}%` }]} />
      </View>
      {alertsOff && Platform.OS !== 'web' ? (
        <Text style={styles.note}>Notifications are off, so there is no alert with the screen off.</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: Spacing.md,
    right: Spacing.md,
    bottom: Spacing.lg,
    backgroundColor: Colors.surfaceRaised,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: Spacing.lg,
    gap: 10,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: -8 },
    elevation: 12,
  },
  over: { backgroundColor: Colors.accent, borderColor: Colors.accent, gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.md },
  texts: { flexShrink: 1 },
  label: { fontSize: 12, color: Colors.textMuted, fontFamily: Fonts.text },
  overLabel: { color: '#2B3410' },
  time: { fontSize: 32, fontWeight: '700', color: Colors.text, fontFamily: Fonts.display },
  overText: { color: Colors.onAccent },
  extra: { fontSize: 18, fontWeight: '700', fontFamily: Fonts.display },
  buttons: { flexDirection: 'row', gap: Spacing.sm },
  button: {
    minWidth: 52,
    height: 44,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  wide: { paddingHorizontal: Spacing.lg },
  overButton: { backgroundColor: 'rgba(15,17,21,0.12)', borderColor: 'rgba(15,17,21,0.25)' },
  buttonText: { color: Colors.text, fontWeight: '600', fontSize: 15, fontFamily: Fonts.text },
  skip: { backgroundColor: Colors.accent, borderColor: Colors.accent, minWidth: 64 },
  skipText: { color: Colors.onAccent, fontWeight: '700' },
  track: { height: 6, borderRadius: 3, backgroundColor: '#2A2F37', overflow: 'hidden' },
  fill: { height: 6, backgroundColor: Colors.accent },
  note: { fontSize: 12, color: Colors.textMuted, fontFamily: Fonts.text },
});
