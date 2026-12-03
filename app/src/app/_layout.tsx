import { DarkTheme, Stack, ThemeProvider, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Colors, Type } from '@/constants/theme';
import { installRestNotifications, platformNotifier } from '@/rest/notifier';
import { refreshRestNotifications, setRestNotifier } from '@/rest/service';
import { openStore, Store } from '@/store';
import { StoreContext } from '@/store/context';
import { startSync, syncNow } from '@/sync/service';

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

  // U2: rest notifications (Android only; nothing on web).
  useEffect(() => {
    if (!store) return;
    if (platformNotifier) setRestNotifier(platformNotifier);
    const uninstall = installRestNotifications(store, (id) => router.push({ pathname: '/workout', params: { id } }));
    refreshRestNotifications(store);
    // U5: sync in the background; the app never waits for it.
    const stopSync = startSync(store);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') {
        refreshRestNotifications(store);
        void syncNow(store);
      }
    });
    return () => {
      uninstall();
      stopSync();
      sub.remove();
    };
  }, [store]);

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
              <Stack.Screen name="visit" />
              <Stack.Screen name="exercise-progress" />
              <Stack.Screen name="exercise" />
              <Stack.Screen name="account" />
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
