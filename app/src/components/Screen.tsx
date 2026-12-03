import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, radius, space } from '../theme';

/** Shared frame for the four U0 screens: a title and an empty-state card. */
export function Screen({ title, subtitle, empty, children }: { title: string; subtitle?: string; empty: string; children?: React.ReactNode }) {
  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.header}>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        <Text style={styles.title} accessibilityRole="header">{title}</Text>
      </View>
      <View style={styles.card}>
        <Text style={styles.empty}>{empty}</Text>
      </View>
      {children}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: space.lg },
  header: { paddingTop: space.md, paddingBottom: space.sm, gap: 2 },
  subtitle: { color: colors.textMuted, fontSize: 13 },
  title: { color: colors.text, fontSize: 28, fontWeight: '700' },
  card: { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md, padding: space.md, marginTop: space.sm },
  empty: { color: colors.textSoft, fontSize: 15 },
});
