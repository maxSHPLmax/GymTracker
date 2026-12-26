/**
 * Settings, opened with the gear on Home: the language (U13, mock v2/Languages.html) and below it
 * account and sync (mock v2/Account.html): not signed in (server address, user name, password),
 * signed in (last sync, changes waiting, Sync now, Sign out) and server not reachable (a plain
 * banner, Try again). An expired session asks for the password again; nothing is deleted.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ChevronLeftIcon } from '@/components/icons';
import { Colors, Fonts, Radius, Spacing, Type } from '@/constants/theme';
import { tr, useT, type Dict } from '@/i18n';
import { LanguageRow } from '@/i18n/language-row';
import { useStore } from '@/store/context';

import { errorText, messageText, refreshStatus, signIn, signOut, syncNow, useSyncStatus } from './service';
import { serverFromPage } from './http';

const WARN = '#F2B35A';

/** "today at 15:42", "yesterday at 19:10", "28 Nov at 09:05". */
export function syncedWhen(iso: string, now = new Date(), t: Dict = tr()): string {
  const d = new Date(iso);
  const time = d.toLocaleTimeString(t.locale, { hour: '2-digit', minute: '2-digit' });
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86400000);
  if (diff === 0) return t.account.today(time);
  if (diff === 1) return t.account.yesterday(time);
  return t.account.onDay(d.toLocaleDateString(t.locale, { day: 'numeric', month: 'short' }), time);
}

export function AccountView({ onBack }: { onBack: () => void }) {
  const store = useStore();
  const t = useT();
  const status = useSyncStatus();
  const [server, setServer] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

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
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.header}>
        <Pressable onPress={onBack} style={styles.back} accessibilityRole="button" accessibilityLabel={t.settings.backToHome}>
          <ChevronLeftIcon color={Colors.textMuted} size={16} />
          <Text style={Type.caption}>{t.tabs.home}</Text>
        </Pressable>
        <Text style={styles.title} accessibilityRole="header">
          {t.settings.title}
        </Text>
      </View>
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <LanguageRow />
        <Text style={[Type.section, styles.section]}>{t.settings.account}</Text>
        {signedIn ? (
          <>
            {offline && status.message ? (
              <View style={styles.banner}>
                <Text style={styles.bannerText}>{messageText(t, status.message)}</Text>
              </View>
            ) : null}
            <View style={[styles.card, styles.gap]}>
              <View style={styles.row}>
                <Text style={styles.name}>{status.username}</Text>
                <Text style={styles.pill}>{t.account.signedIn}</Text>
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
                    ? t.account.syncing
                    : status.lastSyncAt
                      ? (offline ? t.account.lastSync : t.account.synced)(syncedWhen(status.lastSyncAt, undefined, t))
                      : t.account.never}
                </Text>
              </View>
              <Text style={[styles.waiting, status.pending > 0 && offline && styles.warnText]}>
                {t.account.waiting(status.pending)}
              </Text>
              {!offline && status.message ? <Text style={styles.sub}>{messageText(t, status.message)}</Text> : null}
            </View>
            <Pressable
              onPress={() => syncNow(store)}
              disabled={status.state === 'syncing'}
              style={[styles.primary, status.state === 'syncing' && styles.disabled]}
              accessibilityRole="button">
              <Text style={styles.primaryText}>{offline ? t.account.tryAgain : t.account.syncNow}</Text>
            </Pressable>
            <Pressable onPress={() => signOut(store)} style={styles.ghost} accessibilityRole="button">
              <Text style={styles.ghostText}>{t.account.signOut}</Text>
            </Pressable>
            <Text style={styles.note}>{t.account.signOutNote}</Text>
          </>
        ) : (
          <>
            {status.state === 'expired' ? (
              <View style={styles.banner}>
                <Text style={styles.bannerText}>{status.message ? messageText(t, status.message) : t.account.expired}</Text>
              </View>
            ) : (
              <View style={styles.card}>
                <Text style={styles.intro}>{t.account.intro}</Text>
              </View>
            )}
            <Field label={t.account.server}>
              <TextInput
                value={server}
                onChangeText={setServer}
                placeholder="https://your-pi.your-tailnet.ts.net:8447"
                placeholderTextColor={Colors.textFaint}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                style={styles.input}
                accessibilityLabel={t.account.server}
              />
            </Field>
            <Field label={t.account.user}>
              <TextInput
                value={username}
                onChangeText={setUsername}
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.input}
                accessibilityLabel={t.account.user}
              />
            </Field>
            <Field label={t.account.password}>
              <TextInput
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.input}
                accessibilityLabel={t.account.password}
                onSubmitEditing={submit}
              />
            </Field>
            {error ? <Text style={styles.error}>{errorText(t, error)}</Text> : null}
            <Pressable
              onPress={submit}
              disabled={busy || !server.trim() || !username.trim() || !password}
              style={[styles.primary, (busy || !server.trim() || !username.trim() || !password) && styles.disabled]}
              accessibilityRole="button">
              {busy ? <ActivityIndicator color={Colors.onAccent} /> : <Text style={styles.primaryText}>{t.account.signIn}</Text>}
            </Pressable>
            <Text style={styles.note}>{t.account.needsTailscale}</Text>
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
  section: { marginTop: Spacing.sm },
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
