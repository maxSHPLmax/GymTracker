/**
 * Generates assets/sounds/rest_end.wav, the end-of-rest beep (U2, made longer in U8 / D35).
 * The two-tone beep of U2 (880 Hz, then 1175 Hz) played three times with short gaps, about 3 s,
 * so it is not missed while music plays. Synthetic, no third-party audio.
 * Run from app/:  node scripts/make-rest-sound.js
 */
const fs = require('node:fs');
const path = require('node:path');

const RATE = 44100;
const PEAK = 0.85; // about -1.4 dB: loud, never clipping
const FADE_S = 0.01; // soft edges, no clicks

/** [frequency in Hz, or 0 for silence, length in seconds] */
const PAIR = [
  [880, 0.25],
  [0, 0.08],
  [1175, 0.35],
];
const PLAN = [...PAIR, [0, 0.3], ...PAIR, [0, 0.3], ...PAIR, [0, 0.15]];

function samples() {
  const out = [];
  for (const [freq, seconds] of PLAN) {
    const n = Math.round(seconds * RATE);
    const fade = Math.round(FADE_S * RATE);
    for (let i = 0; i < n; i++) {
      if (freq === 0) {
        out.push(0);
        continue;
      }
      const edge = Math.min(1, i / fade, (n - 1 - i) / fade);
      out.push(Math.round(Math.sin((2 * Math.PI * freq * i) / RATE) * PEAK * edge * 32767));
    }
  }
  return out;
}

function wav(data) {
  const body = Buffer.alloc(data.length * 2);
  data.forEach((v, i) => body.writeInt16LE(v, i * 2));
  const head = Buffer.alloc(44);
  head.write('RIFF', 0);
  head.writeUInt32LE(36 + body.length, 4);
  head.write('WAVE', 8);
  head.write('fmt ', 12);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20); // PCM
  head.writeUInt16LE(1, 22); // mono
  head.writeUInt32LE(RATE, 24);
  head.writeUInt32LE(RATE * 2, 28);
  head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34);
  head.write('data', 36);
  head.writeUInt32LE(body.length, 40);
  return Buffer.concat([head, body]);
}

const file = path.join(__dirname, '..', 'assets', 'sounds', 'rest_end.wav');
fs.writeFileSync(file, wav(samples()));
console.log(`Wrote ${file}`);
