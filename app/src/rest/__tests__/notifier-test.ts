/**
 * Android end-alert channels (U8, U14): a channel's settings cannot change after it is created, so
 * each change comes with new channel ids and the older channels are deleted.
 */
import * as Notifications from 'expo-notifications';

import { setLang } from '@/i18n';

import { REST_END_VIBRATION } from '../rest';
import { END_CHANNEL, OLD_END_CHANNELS, platformNotifier } from '../notifier.native';

jest.mock('expo-notifications', () => ({
  AndroidAudioUsage: { ALARM: 4 },
  AndroidAudioContentType: { SONIFICATION: 4 },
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

test('setup deletes the older end channels and creates one alarm channel that is silent itself', async () => {
  await platformNotifier.prepare();
  const deleted = (Notifications.deleteNotificationChannelAsync as jest.Mock).mock.calls.map((c) => c[0]);
  expect(deleted).toEqual(OLD_END_CHANNELS);
  expect(deleted).toEqual(expect.arrayContaining(['rest_end_sound_vibrate', 'rest_end_sound_vibrate_v2', 'rest_end_sound_vibrate_v3', 'rest_end_sound_v4', 'rest_end_silent_v4']));
  const created = new Map((Notifications.setNotificationChannelAsync as jest.Mock).mock.calls.map((c) => [c[0], c[1]]));
  expect(created.get(END_CHANNEL)).toMatchObject({ sound: null, enableVibrate: false, audioAttributes: { usage: 4, contentType: 4 } });
  for (const old of OLD_END_CHANNELS) expect(created.has(old)).toBe(false);
});

test.each([
  [true, true, 'rest_end.wav', REST_END_VIBRATION],
  [true, false, 'rest_end.wav', undefined],
  [false, true, false, REST_END_VIBRATION],
  [false, false, false, undefined],
])('switches: sound %s, vibrate %s', async (sound, vibrate, file, pattern) => {
  jest.clearAllMocks();
  const endAt = Date.now() + 60000;
  const state = { workoutId: 'w', setId: 's', exerciseId: 'own', exerciseName: 'Own lift', setNo: 1, startedAt: endAt - 60000, endAt, totalMs: 60000, dismissed: false };
  await platformNotifier.show(state as never, null, { sound, vibrate });
  const end = (Notifications.scheduleNotificationAsync as jest.Mock).mock.calls.map((c) => c[0]).find((n) => n.identifier === 'rest_end');
  expect(end.trigger.channelId).toBe(END_CHANNEL);
  expect(end.content.sound).toBe(file);
  expect(end.content.vibrate).toEqual(pattern);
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
