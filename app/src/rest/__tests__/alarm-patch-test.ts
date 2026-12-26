/**
 * @jest-environment node
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const app = join(__dirname, '..', '..', '..');

/**
 * U14 (D47): Android 16 and newer ring in Vibrate mode only for notifications labelled as an alarm.
 * expo-notifications cannot set the label, so patches/ adds it, and starts the vibration itself. If a library update drops the patch
 * or the build from source, the alert goes silent in Vibrate mode with no error.
 */
test('expo-notifications is patched (alarm label, own vibration) and built from source', () => {
  const src = join(app, 'node_modules/expo-notifications/android/src/main/java/expo/modules/notifications');
  const builder = readFileSync(join(src, 'notifications/presentation/builders/ExpoNotificationBuilder.kt'), 'utf8');
  const presenter = readFileSync(join(src, 'service/delegates/ExpoPresentationDelegate.kt'), 'utf8');
  expect(presenter).toContain('runCatching { vibrateAsAlarm(notification) }');
  expect(builder).toContain('setCategory(NotificationCompat.CATEGORY_ALARM)');
  const pkg = JSON.parse(readFileSync(join(app, 'package.json'), 'utf8'));
  expect(pkg.expo.autolinking.android.buildFromSource).toContain('expo-notifications');
});
