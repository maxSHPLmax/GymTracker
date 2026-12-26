/**
 * @jest-environment node
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const app = join(__dirname, '..', '..', '..');

/**
 * U14 (D47): Android 16 and newer ring in Vibrate mode only for notifications labelled as an alarm.
 * expo-notifications cannot set the label, so patches/ adds it. If a library update drops the patch
 * or the build from source, the alert goes silent in Vibrate mode with no error.
 */
test('expo-notifications is patched to label alarm channels as alarms, and is built from source', () => {
  const builder = readFileSync(
    join(app, 'node_modules/expo-notifications/android/src/main/java/expo/modules/notifications/notifications/presentation/builders/ExpoNotificationBuilder.kt'),
    'utf8',
  );
  expect(builder).toContain('setCategory(NotificationCompat.CATEGORY_ALARM)');
  const pkg = JSON.parse(readFileSync(join(app, 'package.json'), 'utf8'));
  expect(pkg.expo.autolinking.android.buildFromSource).toContain('expo-notifications');
});
