/** U14 (D47): the in-app alert sounds in Vibrate and Silent mode too; each switch still turns its part off. */
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { Vibration } from 'react-native';

import { playRestEnd } from '../alert';
import { REST_END_VIBRATION } from '../rest';

jest.mock('expo-audio', () => ({
  setAudioModeAsync: jest.fn(() => Promise.resolve()),
  createAudioPlayer: jest.fn(() => ({ seekTo: jest.fn(() => Promise.resolve()), play: jest.fn() })),
}));

test('sound off: vibrates only', async () => {
  const vibrate = jest.spyOn(Vibration, 'vibrate').mockImplementation(() => {});
  await playRestEnd({ sound: false, vibrate: true });
  expect(vibrate).toHaveBeenCalledWith(REST_END_VIBRATION);
  expect(createAudioPlayer).not.toHaveBeenCalled();
});

test('sound on: plays whatever the ringer mode', async () => {
  const vibrate = jest.spyOn(Vibration, 'vibrate').mockImplementation(() => {});
  vibrate.mockClear();
  await playRestEnd({ sound: true, vibrate: false });
  expect(vibrate).not.toHaveBeenCalled();
  expect(setAudioModeAsync).toHaveBeenCalledWith(expect.objectContaining({ playsInSilentMode: true }));
  expect((createAudioPlayer as jest.Mock).mock.results[0].value.play).toHaveBeenCalled();
});
