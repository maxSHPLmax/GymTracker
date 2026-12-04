/**
 * Android end-alert channels (U8, D35): a channel's sound cannot change after it is created, so the
 * longer sound comes with new channel ids and the U2 channels are deleted.
 */
import * as Notifications from 'expo-notifications';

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
