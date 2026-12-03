/** In-app alert at the end of a rest (screen B): a short bundled beep and a vibration, each if switched on. */
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { Vibration } from 'react-native';

import type { RestSwitches } from './rest';

const VIBRATION = [0, 400, 200, 400];
let player: AudioPlayer | null = null;
let modeSet = false;

export async function playRestEnd(switches: RestSwitches): Promise<void> {
  if (switches.vibrate) {
    try {
      Vibration.vibrate(VIBRATION);
    } catch {
      // Not every browser can vibrate.
    }
  }
  if (!switches.sound) return;
  try {
    if (!modeSet) {
      // Mix with the user's music instead of stopping it; respect the silent switch.
      await setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'duckOthers' });
      modeSet = true;
    }
    if (!player) player = createAudioPlayer(require('../../assets/sounds/rest_end.wav'));
    await player.seekTo(0);
    player.play();
  } catch (e) {
    console.warn('Rest sound failed', e);
  }
}
