/** Small pieces shared by the library screens (U3): group chips and the pick-up of a new exercise. */
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useT } from '@/i18n';
import { Colors, Fonts } from '@/constants/theme';

import { GROUP_FILTERS, type GroupFilter } from './library';

export function GroupChips({ value, onChange }: { value: GroupFilter; onChange: (g: GroupFilter) => void }) {
  const t = useT();
  return (
    <View style={styles.chips}>
      {GROUP_FILTERS.map((g) => {
        const on = g === value;
        return (
          <Pressable
            key={g}
            onPress={() => onChange(g)}
            style={[styles.chip, on && styles.chipOn]}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}>
            <Text style={[styles.chipText, on && styles.chipTextOn]}>{t.groups[g]}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * "+ New" in the picker opens the exercise form; the form leaves the new exercise's id here and the
 * picker takes it on return, so the new exercise comes back already ticked.
 */
let pendingPick: string | null = null;

export function leavePendingPick(id: string): void {
  pendingPick = id;
}

export function takePendingPick(): string | null {
  const id = pendingPick;
  pendingPick = null;
  return id;
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: Colors.accent, borderColor: Colors.accent },
  chipText: { color: Colors.textSoft, fontSize: 13, fontWeight: '500', fontFamily: Fonts.text },
  chipTextOn: { color: Colors.onAccent, fontWeight: '600' },
});
