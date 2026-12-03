import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Colors, Type } from '@/constants/theme';
import { openStore, Store } from '@/store';
import { StoreContext } from '@/store/context';

const theme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: Colors.accent,
    background: Colors.background,
    card: Colors.background,
    text: Colors.text,
    border: Colors.border,
  },
};

export default function RootLayout() {
  const [error, setError] = useState<string | null>(null);
  const [store, setStore] = useState<Store | null>(null);

  useEffect(() => {
    openStore().then(
      (opened) => setStore(opened.store),
      (e: unknown) => setError(e instanceof Error ? e.message : String(e)),
    );
  }, []);

  return (
    <SafeAreaProvider>
      <ThemeProvider value={theme}>
        <StatusBar style="light" />
        {error ? (
          <View style={styles.error}>
            <Text style={Type.body}>The local database could not be opened.</Text>
            <Text style={Type.caption}>{error}</Text>
          </View>
        ) : store ? (
          <StoreContext.Provider value={store}>
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Colors.background } }}>
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="workout" />
              <Stack.Screen name="plan-day" />
              <Stack.Screen name="add-exercise" options={{ presentation: 'modal' }} />
            </Stack>
          </StoreContext.Provider>
        ) : (
          <View style={styles.loading} />
        )}
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, backgroundColor: Colors.background },
  error: { flex: 1, backgroundColor: Colors.background, padding: 24, gap: 8, justifyContent: 'center' },
});
