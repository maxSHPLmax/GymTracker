import { DarkTheme, Stack, ThemeProvider, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Colors, Type } from '@/constants/theme';
import { onLangChange, setLang, useT } from '@/i18n';
import { applyLanguage, deviceLang } from '@/i18n/language';
import { installRestNotifications, platformNotifier } from '@/rest/notifier';
import { refreshRestNotifications, relabelRest, setRestNotifier } from '@/rest/service';
import { openStore, Store } from '@/store';
import { StoreContext, onChange } from '@/store/context';
import { startSync, syncNow } from '@/sync/service';

// Until the store is open, and if it cannot be opened, the texts follow the device.
setLang(deviceLang());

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
  const t = useT();
  const [error, setError] = useState<string | null>(null);
  const [store, setStore] = useState<Store | null>(null);

  useEffect(() => {
    openStore().then(
      async (opened) => {
        // U13: the chosen language is set before the first screen shows.
        await applyLanguage(opened.store).catch((e) => console.warn('Language setting not read', e));
        setStore(opened.store);
      },
      (e: unknown) => setError(e instanceof Error ? e.message : String(e)),
    );
  }, []);

  // U2: rest notifications (Android only; nothing on web).
  useEffect(() => {
    if (!store) return;
    if (platformNotifier) setRestNotifier(platformNotifier);
    const uninstall = installRestNotifications(store, (id) => router.push({ pathname: '/workout', params: { id } }));
    refreshRestNotifications(store);
    // U13: the language may come with a sync; a running rest is announced in the new language.
    const offChange = onChange(() => void applyLanguage(store));
    const offLang = onLangChange(() => void relabelRest(store));
    // U5: sync in the background; the app never waits for it.
    const stopSync = startSync(store);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') {
        void applyLanguage(store); // the device's language may have changed
        refreshRestNotifications(store);
        void syncNow(store);
      }
    });
    return () => {
      uninstall();
      offChange();
      offLang();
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
            <Text style={Type.body}>{t.app.dbError}</Text>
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
