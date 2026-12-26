/** In-app alert at the end of a rest (screen B): the bundled beep (about 3 s since U8) and a vibration, each if switched on. */
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { Vibration } from 'react-native';

import { REST_END_VIBRATION, type RestSwitches } from './rest';
let player: AudioPlayer | null = null;
let modeSet = false;

export async function playRestEnd(switches: RestSwitches): Promise<void> {
  if (switches.vibrate) {
    try {
      Vibration.vibrate(REST_END_VIBRATION);
    } catch {
      // Not every browser can vibrate.
    }
  }
  if (!switches.sound) return;
  try {
    if (!modeSet) {
      // Mix with the user's music instead of stopping it; play in Vibrate and Silent mode too (D47).
      await setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'duckOthers' });
      modeSet = true;
    }
    if (!player) player = createAudioPlayer(require('../../assets/sounds/rest_end.wav'));
    await player.seekTo(0);
    player.play();
  } catch (e) {
    console.warn('Rest sound failed', e);
  }
}
