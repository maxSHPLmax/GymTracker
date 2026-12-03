/**
 * Account and sync (mock v2/Account.html): not signed in (server address, user name, password),
 * signed in (last sync, changes waiting, Sync now, Sign out) and server not reachable (a plain
 * banner, Try again). An expired session asks for the password again; nothing is deleted.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ChevronLeftIcon } from '@/components/icons';
import { Colors, Fonts, Radius, Spacing, Type } from '@/constants/theme';
import { useStore } from '@/store/context';

import { refreshStatus, signIn, signOut, syncNow, useSyncStatus } from './service';
import { serverFromPage } from './http';

const WARN = '#F2B35A';

/** "today at 15:42", "yesterday at 19:10", "28 Nov at 09:05". */
export function syncedWhen(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86400000);
  if (diff === 0) return `today at ${time}`;
  if (diff === 1) return `yesterday at ${time}`;
  return `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} at ${time}`;
}

export function AccountView({ onBack }: { onBack: () => void }) {
  const store = useStore();
  const status = useSyncStatus();
  const [server, setServer] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void refreshStatus(store).then((s) => {
      setServer((v) => v || s.server || (Platform.OS === 'web' ? serverFromPage(globalThis.location?.origin) : ''));
      setUsername((v) => v || s.username || '');
    });
  }, [store]);

  const signedIn = status.state !== 'signedOut' && status.state !== 'expired';
  const offline = status.state === 'offline' || status.state === 'error';

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await signIn(store, server, username, password);
      setPassword('');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.header}>
        <Pressable onPress={onBack} style={styles.back} accessibilityRole="button" accessibilityLabel="Back to Home">
          <ChevronLeftIcon color={Colors.textMuted} size={16} />
          <Text style={Type.caption}>Home</Text>
        </Pressable>
        <Text style={styles.title} accessibilityRole="header">
          Account
        </Text>
      </View>
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        {signedIn ? (
          <>
            {offline && status.message ? (
              <View style={styles.banner}>
                <Text style={styles.bannerText}>{status.message}</Text>
              </View>
            ) : null}
            <View style={[styles.card, styles.gap]}>
              <View style={styles.row}>
                <Text style={styles.name}>{status.username}</Text>
                <Text style={styles.pill}>Signed in</Text>
              </View>
              <Text style={styles.sub}>{status.server?.replace(/^https?:\/\//, '')}</Text>
              <View style={styles.state}>
                {status.state === 'syncing' ? (
                  <ActivityIndicator size="small" color={Colors.accent} />
                ) : (
                  <View style={[styles.dot, offline && styles.dotWarn]} />
                )}
                <Text style={styles.stateText}>
                  {status.state === 'syncing'
                    ? 'Syncing…'
                    : status.lastSyncAt
                      ? `${offline ? 'Last sync' : 'Synced'} ${syncedWhen(status.lastSyncAt)}`
                      : 'Not synced yet'}
                </Text>
              </View>
              <Text style={[styles.waiting, status.pending > 0 && offline && styles.warnText]}>
                {status.pending} {status.pending === 1 ? 'change' : 'changes'} waiting
              </Text>
              {!offline && status.message ? <Text style={styles.sub}>{status.message}</Text> : null}
            </View>
            <Pressable
              onPress={() => syncNow(store)}
              disabled={status.state === 'syncing'}
              style={[styles.primary, status.state === 'syncing' && styles.disabled]}
              accessibilityRole="button">
              <Text style={styles.primaryText}>{offline ? 'Try again' : 'Sync now'}</Text>
            </Pressable>
            <Pressable onPress={() => signOut(store)} style={styles.ghost} accessibilityRole="button">
              <Text style={styles.ghostText}>Sign out</Text>
            </Pressable>
            <Text style={styles.note}>Signing out keeps all data on this device.</Text>
          </>
        ) : (
          <>
            {status.state === 'expired' ? (
              <View style={styles.banner}>
                <Text style={styles.bannerText}>{status.message ?? 'Your session has expired. Sign in again; nothing on this device is lost.'}</Text>
              </View>
            ) : (
              <View style={styles.card}>
                <Text style={styles.intro}>
                  Sign in to keep your workouts on your own server and see them on the web. Without signing in, everything stays on this
                  device.
                </Text>
              </View>
            )}
            <Field label="Server address">
              <TextInput
                value={server}
                onChangeText={setServer}
                placeholder="https://your-pi.your-tailnet.ts.net:8447"
                placeholderTextColor={Colors.textFaint}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                style={styles.input}
                accessibilityLabel="Server address"
              />
            </Field>
            <Field label="User name">
              <TextInput
                value={username}
                onChangeText={setUsername}
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.input}
                accessibilityLabel="User name"
              />
            </Field>
            <Field label="Password">
              <TextInput
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.input}
                accessibilityLabel="Password"
                onSubmitEditing={submit}
              />
            </Field>
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <Pressable
              onPress={submit}
              disabled={busy || !server.trim() || !username.trim() || !password}
              style={[styles.primary, (busy || !server.trim() || !username.trim() || !password) && styles.disabled]}
              accessibilityRole="button">
              {busy ? <ActivityIndicator color={Colors.onAccent} /> : <Text style={styles.primaryText}>Sign in</Text>}
            </Pressable>
            <Text style={styles.note}>Needs Tailscale to be on.</Text>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  header: { paddingHorizontal: Spacing.xl, paddingTop: Spacing.lg, paddingBottom: Spacing.sm, gap: 2 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 32, alignSelf: 'flex-start' },
  title: { color: Colors.text, fontSize: 24, fontWeight: '700', fontFamily: Fonts.display },
  body: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.xxl, gap: Spacing.md },
  card: { backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, padding: 14 },
  gap: { gap: 10 },
  intro: { color: Colors.textMuted, fontSize: 13, fontFamily: Fonts.text },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  name: { color: Colors.text, fontWeight: '700', fontSize: 15, fontFamily: Fonts.text },
  pill: {
    fontSize: 11,
    color: Colors.accent,
    backgroundColor: 'rgba(200,242,90,0.14)',
    borderRadius: 99,
    paddingHorizontal: 8,
    paddingVertical: 3,
    overflow: 'hidden',
    fontFamily: Fonts.text,
  },
  sub: { color: Colors.textMuted, fontSize: 13, fontFamily: Fonts.text },
  state: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: Colors.accent },
  dotWarn: { backgroundColor: WARN },
  stateText: { color: Colors.text, fontSize: 14, fontFamily: Fonts.text },
  waiting: { color: Colors.textMuted, fontSize: 14, fontFamily: Fonts.text },
  warnText: { color: WARN },
  banner: { borderRadius: Radius.sm, padding: 12, backgroundColor: 'rgba(242,179,90,0.12)', borderWidth: 1, borderColor: WARN },
  bannerText: { color: Colors.text, fontSize: 13, fontFamily: Fonts.text },
  field: { gap: 6 },
  label: { color: Colors.textMuted, fontSize: 12, fontFamily: Fonts.text },
  input: {
    height: 44,
    borderRadius: 10,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: Spacing.md,
    color: Colors.text,
    fontSize: 15,
    fontFamily: Fonts.text,
  },
  error: { color: '#F2785A', fontSize: 13, fontFamily: Fonts.text },
  primary: { height: 48, borderRadius: Radius.sm, backgroundColor: Colors.accent, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: Colors.onAccent, fontWeight: '600', fontSize: 16, fontFamily: Fonts.text },
  disabled: { opacity: 0.5 },
  ghost: { height: 44, borderRadius: Radius.sm, borderWidth: 1, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center' },
  ghostText: { color: Colors.text, fontSize: 15, fontFamily: Fonts.text },
  note: { color: Colors.textMuted, fontSize: 12, fontFamily: Fonts.text },
});
