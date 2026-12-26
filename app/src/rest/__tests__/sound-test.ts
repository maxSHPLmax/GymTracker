/**
 * @jest-environment node
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { REST_END_VIBRATION } from '../rest';

describe('end-of-rest sound (U8, D35)', () => {
  const wav = readFileSync(join(__dirname, '..', '..', '..', 'assets', 'sounds', 'rest_end.wav'));

  test('rest_end.wav is 16-bit mono PCM, 2.5 to 4 s long, and never clips', () => {
    expect(wav.toString('ascii', 0, 4)).toBe('RIFF');
    expect(wav.toString('ascii', 8, 12)).toBe('WAVE');
    expect(wav.readUInt16LE(20)).toBe(1);
    expect(wav.readUInt16LE(22)).toBe(1);
    expect(wav.readUInt16LE(34)).toBe(16);
    const rate = wav.readUInt32LE(24);
    const bytes = wav.readUInt32LE(40);
    const seconds = bytes / 2 / rate;
    expect(seconds).toBeGreaterThanOrEqual(2.5);
    expect(seconds).toBeLessThanOrEqual(4);
    let peak = 0;
    for (let i = 44; i + 1 < 44 + bytes; i += 2) peak = Math.max(peak, Math.abs(wav.readInt16LE(i)));
    expect(peak).toBeGreaterThan(20000);
    expect(peak).toBeLessThan(32767);
  });

  test('the vibration is five separate long pulses, at least as long as the sound (U14, D47)', () => {
    const total = REST_END_VIBRATION.reduce((a, b) => a + b, 0);
    expect(REST_END_VIBRATION.filter((_, i) => i % 2 === 1)).toEqual([600, 600, 600, 600, 600]);
    expect(total).toBeGreaterThan(2800);
    expect(total).toBeLessThan(6000);
  });
});
