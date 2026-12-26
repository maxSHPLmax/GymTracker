/**
 * Android end-alert channels (U8, D35): a channel's sound cannot change after it is created, so the
 * longer sound comes with new channel ids and the U2 channels are deleted.
 */
import * as Notifications from 'expo-notifications';

import { setLang } from '@/i18n';

import { REST_END_VIBRATION } from '../rest';
import { END_CHANNELS, OLD_END_CHANNELS, platformNotifier } from '../notifier.native';

jest.mock('expo-notifications', () => ({
  AndroidImportance: { LOW: 2, MAX: 5 },
  AndroidNotificationVisibility: { PUBLIC: 1 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
  setNotificationChannelAsync: jest.fn(() => Promise.resolve(null)),
  deleteNotificationChannelAsync: jest.fn(() => Promise.resolve()),
  setNotificationCategoryAsync: jest.fn(() => Promise.resolve(null)),
  getPermissionsAsync: jest.fn(() => Promise.resolve({ granted: false, canAskAgain: false })),
  requestPermissionsAsync: jest.fn(),
  cancelScheduledNotificationAsync: jest.fn(() => Promise.resolve()),
  dismissNotificationAsync: jest.fn(() => Promise.resolve()),
  scheduleNotificationAsync: jest.fn(() => Promise.resolve('')),
}));

test('setup deletes the U2 end channels and creates the _v2 ones with the long sound and vibration', async () => {
  await platformNotifier.prepare();
  const deleted = (Notifications.deleteNotificationChannelAsync as jest.Mock).mock.calls.map((c) => c[0]);
  expect(deleted).toEqual(OLD_END_CHANNELS);
  const created = new Map((Notifications.setNotificationChannelAsync as jest.Mock).mock.calls.map((c) => [c[0], c[1]]));
  for (const id of Object.values(END_CHANNELS)) expect(id).toMatch(/_v2$/);
  for (const old of OLD_END_CHANNELS) expect(created.has(old)).toBe(false);
  expect(created.get(END_CHANNELS.both)).toMatchObject({ sound: 'rest_end.wav', enableVibrate: true, vibrationPattern: REST_END_VIBRATION });
  expect(created.get(END_CHANNELS.sound)).toMatchObject({ sound: 'rest_end.wav', enableVibrate: false });
  expect(created.get(END_CHANNELS.vibrate)).toMatchObject({ sound: null, vibrationPattern: REST_END_VIBRATION });
  expect(created.get(END_CHANNELS.none)).toMatchObject({ sound: null, enableVibrate: false });
});

test('U13: after a language change the channels, buttons and texts come in the new language', async () => {
  jest.clearAllMocks();
  setLang('ru');
  const endAt = Date.now() + 60000;
  const state = { workoutId: 'w', setId: 's', exerciseId: 'own', exerciseName: 'Own lift', setNo: 1, startedAt: endAt - 60000, endAt, totalMs: 60000, dismissed: false };
  const next = { setId: 'n', exerciseId: 'own', exerciseName: 'Own lift', setNo: 2, weight_kg: 72.5, reps: 8 };
  await platformNotifier.show(state as never, next as never, { sound: true, vibrate: true });
  setLang('en');
  const channels = (Notifications.setNotificationChannelAsync as jest.Mock).mock.calls.map((c) => c[1].name);
  expect(channels).toContain('Идёт отдых');
  expect((Notifications.setNotificationCategoryAsync as jest.Mock).mock.calls[0][1][1].buttonTitle).toBe('Пропустить');
  const texts = (Notifications.scheduleNotificationAsync as jest.Mock).mock.calls.map((c) => `${c[0].content.title} | ${c[0].content.body}`).join('\n');
  expect(texts).toContain('Выполнено: Own lift, подход 1');
  expect(texts).toContain('Отдых окончен: Own lift, подход 2 | 72,5 кг × 8');
});
