import fs from 'node:fs';

import { findGrid } from '../../src/domain/import/boxes.ts';

// Finds the boxes of a table in a small grey picture, for score.sh.
// boxes.mts <raw> <width> <height> <width of the big picture> <out.json>
const [raw, width, height, big, out] = process.argv.slice(2) as string[];
const grid = findGrid({
  ...{ width: Number(width), height: Number(height) },
  grey: new Uint8Array(fs.readFileSync(raw!)),
});
const by = Number(big) / Number(width);
const lines = (grid?.boxes ?? []).flatMap(({ row, column, lines: own }) =>
  own.map(({ quad, light }) => ({ row, column, light, quad: quad.map((value) => value * by) })),
);
fs.writeFileSync(out!, JSON.stringify(lines));
fs.writeFileSync(`${out}.size`, `${grid?.rows ?? 0}x${grid?.columns ?? 0}`);
