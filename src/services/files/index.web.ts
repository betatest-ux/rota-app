/* Only for looking at screens in a browser while building them. Nothing here reaches a phone. */
import type { Files } from './types';

const sample = { url: 'sample', name: 'rota.jpg' };
const week = ['Mon 4', 'Tue 5', 'Wed 6', 'Thu 7', 'Fri 8', 'Sat 9', 'Sun 10'];
const rows = [
  ['Name', ...week],
  ['Amy Example', 'E', 'E', '', '22:00-07:30', 'OFF', 'LD', 'L'],
  ['Ben Sample', 'L', '', 'E', 'E', 'SI', 'OFF', ''],
];
const words = rows.flatMap((row, y) =>
  row.flatMap((text, x) =>
    text === ''
      ? []
      : [{ text, x0: x * 200, y0: y * 60, x1: x * 200 + text.length * 10, y1: y * 60 + 20 }],
  ),
);
export const files: Files = {
  takePicture: async () => sample,
  choosePicture: async () => sample,
  chooseFile: async () => sample,
  bytes: async () => new Uint8Array([0xff, 0xd8, 0]),
  forget: () => undefined,
  reader: {
    openAsync: async () => ({
      ...{ pages: 1, width: 400, height: 300 },
      small: { width: 400, height: 300, grey: new Uint8Array(120_000).fill(255) },
    }),
    readAsync: async () => [],
    wordsAsync: async () => words,
    codeAsync: async () => null,
    close: () => undefined,
  },
  share: async () => undefined,
  shareText: async () => undefined,
  print: async (html) => {
    const page = window.open('', '_blank');
    page?.document.write(html);
    return new Uint8Array();
  },
};
