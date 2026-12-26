/**
 * @jest-environment node
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const app = join(__dirname, '..', '..', '..');

/**
 * U14 (D47): patches/ makes expo-notifications label the alert as an alarm and play its sound and
 * vibration itself. If a library update drops the patch or the build from source, the alert goes
 * silent with no error.
 */
test('expo-notifications is patched (alarm label, own sound and vibration) and built from source', () => {
  const src = join(app, 'node_modules/expo-notifications/android/src/main/java/expo/modules/notifications');
  const builder = readFileSync(join(src, 'notifications/presentation/builders/ExpoNotificationBuilder.kt'), 'utf8');
  const presenter = readFileSync(join(src, 'service/delegates/ExpoPresentationDelegate.kt'), 'utf8');
  expect(presenter).toContain('alertAsAlarm(notification)');
  expect(readFileSync(join(src, 'service/AlarmSoundService.kt'), 'utf8')).toContain('setUsage(AudioAttributes.USAGE_ALARM)');
  const manifest = readFileSync(join(src, '../../../../AndroidManifest.xml'), 'utf8');
  expect(manifest).toContain('android:foregroundServiceType="systemExempted"');
  expect(builder).toContain('setCategory(NotificationCompat.CATEGORY_ALARM)');
  const pkg = JSON.parse(readFileSync(join(app, 'package.json'), 'utf8'));
  expect(pkg.expo.autolinking.android.buildFromSource).toContain('expo-notifications');
});
