// Makes the reminder sounds in assets/sounds, so that there is no licence to keep track of.
// Usage: node scripts/make-sounds.mjs
import { Buffer } from 'node:buffer';
import { writeFileSync } from 'node:fs';

const RATE = 16_000;
/** iPhones play the ordinary sound instead of any file that is 30 seconds or longer. */
const LONG = 28;
const fade = (time, length) => Math.max(0, 1 - time / length) ** 3;
const wave = (hertz, time) => Math.sin(2 * Math.PI * hertz * time);
/** One note, with a quick start so that it does not click. */
const note = (time, from, length, parts) => {
  const at = time - from;
  if (at < 0 || at > length) return 0;
  const level = parts.reduce((sum, [hertz, volume]) => sum + volume * wave(hertz, at), 0);
  return level * Math.min(1, at / 0.008) * fade(at, length);
};
const bell = (hertz) => [
  ...[
    [hertz, 0.45],
    [hertz * 2.01, 0.22],
    [hertz * 2.76, 0.14],
    [hertz * 5.4, 0.06],
  ],
];
const beep = (time, from) => {
  const at = time - from;
  if (at < 0 || at > 0.16) return 0;
  const edge = Math.min(1, at / 0.006, (0.16 - at) / 0.006);
  return edge * (0.5 * wave(988, at) + 0.3 * wave(1976, at) + 0.15 * wave(2964, at));
};
const sounds = {
  chime: {
    every: 3,
    at: (t) =>
      note(t, 0, 1.6, [
        [523.25, 0.4],
        [1046.5, 0.1],
      ]) +
      note(t, 0.22, 1.6, [
        [659.25, 0.4],
        [1318.5, 0.08],
      ]) +
      note(t, 0.44, 2, [
        [783.99, 0.4],
        [1568, 0.08],
      ]),
  },
  bells: { every: 2.4, at: (t) => note(t, 0, 2, bell(880)) + note(t, 0.5, 1.9, bell(659.25)) },
  beeps: { every: 1, at: (t) => beep(t, 0) + beep(t, 0.24) + beep(t, 0.48) },
};

function wav(seconds, level) {
  const count = Math.round(seconds * RATE);
  const file = Buffer.alloc(44 + count * 2);
  file.write('RIFF', 0);
  file.writeUInt32LE(36 + count * 2, 4);
  file.write('WAVEfmt ', 8);
  file.writeUInt32LE(16, 16);
  file.writeUInt16LE(1, 20);
  file.writeUInt16LE(1, 22);
  file.writeUInt32LE(RATE, 24);
  file.writeUInt32LE(RATE * 2, 28);
  file.writeUInt16LE(2, 32);
  file.writeUInt16LE(16, 34);
  file.write('data', 36);
  file.writeUInt32LE(count * 2, 40);
  for (let i = 0; i < count; i++) {
    const value = Math.max(-1, Math.min(1, level(i / RATE)));
    file.writeInt16LE(Math.round(value * 32_000), 44 + i * 2);
  }
  return file;
}
for (const [name, { every, at }] of Object.entries(sounds)) {
  writeFileSync(
    `assets/sounds/${name}.wav`,
    wav(Math.max(every, 1.5), (t) => at(t % every) * 0.8),
  );
  const long = Math.floor(LONG / every) * every;
  writeFileSync(
    `assets/sounds/${name}_long.wav`,
    wav(long, (t) => at(t % every)),
  );
}
