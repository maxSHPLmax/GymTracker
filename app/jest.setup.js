// Native audio is not available under Jest; the rest end sound is a no-op in tests.
jest.mock('expo-audio', () => ({
  createAudioPlayer: () => ({ seekTo: async () => {}, play: () => {}, remove: () => {} }),
  setAudioModeAsync: async () => {},
}));
