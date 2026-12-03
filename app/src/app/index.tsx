import { useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { Screen } from '../components/Screen';
import { openLocalDb } from '../db/expo';
import { colors } from '../theme';

export default function Home() {
  const [status, setStatus] = useState('Opening local store…');

  useEffect(() => {
    openLocalDb()
      .then(({ version }) => setStatus(`Local store ready · schema v${version}`))
      .catch((e) => setStatus(`Local store error: ${e instanceof Error ? e.message : String(e)}`));
  }, []);

  return (
    <Screen title="Gym" subtitle="Foundation build (U0)" empty="No workouts yet. Starting a workout arrives in the next unit.">
      <Text style={styles.status} testID="store-status">{status}</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  status: { color: colors.textMuted, fontSize: 12, marginTop: 12 },
});
