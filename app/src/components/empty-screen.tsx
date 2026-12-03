/** Placeholder screen for U0: the screen's header in the mock style and a note on which unit fills it. */
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Colors, Radius, Spacing, Type } from '@/constants/theme';

export function EmptyScreen({ title, caption, note }: { title: string; caption?: string; note: string }) {
  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.header}>
        {caption ? <Text style={Type.caption}>{caption}</Text> : null}
        <Text style={Type.title} accessibilityRole="header">
          {title}
        </Text>
      </View>
      <View style={styles.card}>
        <Text style={styles.note}>{note}</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  header: { paddingHorizontal: Spacing.xl, paddingTop: Spacing.xxl, paddingBottom: Spacing.sm, gap: 2 },
  card: {
    marginHorizontal: Spacing.xl,
    marginTop: Spacing.md,
    padding: Spacing.lg,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  note: { ...Type.body, color: Colors.textMuted },
});
