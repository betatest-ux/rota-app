import { type Picture, findGrid } from './boxes';
import { readTable } from './table';
import { type Word, tableFromWords, tidyReading } from './words';

type Sheet = {
  across: number[];
  down: number[];
  ink: [number, number][];
  line: number;
  paper: number;
};
/** Draws a table. `tilt` moves each point, so that the page can lean or bend. */
function draw(
  { across, down, ink, line, paper }: Sheet,
  tilt: (x: number, y: number) => [number, number] = (x, y) => [x, y],
  hidden: (row: number, column: number) => boolean = () => false,
): Picture {
  const [width, height] = [1200, 800];
  const grey = new Uint8Array(width * height).fill(paper);
  const dot = (x: number, y: number, shade: number) => {
    const [a, b] = tilt(x, y).map(Math.round) as [number, number];
    for (let i = 0; i < 2; i++)
      for (let j = 0; j < 2; j++)
        if (a + i < width && b + j < height) grey[(b + j) * width + a + i] = shade;
  };
  const [left, right, top, bottom] = [across[0]!, across.at(-1)!, down[0]!, down.at(-1)!];
  for (const y of down) for (let x = left; x <= right; x++) dot(x, y, line);
  across.forEach((x, column) => {
    for (let y = top; y <= bottom; y++) {
      const row = down.findIndex((each) => each > y) - 1;
      if (!hidden(row, column)) dot(x, y, line);
    }
  });
  for (const [row, column] of ink) {
    const x = (across[column]! + across[column + 1]!) / 2;
    const y = (down[row]! + down[row + 1]!) / 2;
    // An H, more or less.
    for (let i = -8; i <= 8; i++)
      for (const [a, b] of [
        [-6, i],
        [6, i],
        [(i * 6) / 8, 0],
      ] as const)
        dot(x + a, y + b, paper > 128 ? 20 : 240);
  }
  return { width, height, grey };
}

const sheet: Sheet = {
  across: [100, 300, 400, 500, 620, 720, 820, 920],
  down: [150, 200, 250, 300, 350, 410],
  ink: [
    ...[1, 2, 3, 4, 5, 6].map((column): [number, number] => [0, column]),
    ...([
      [1, 0],
      [1, 2],
      [2, 0],
      [2, 3],
      [3, 0],
      [3, 6],
      [4, 0],
    ] as [number, number][]),
  ],
  ...{ line: 60, paper: 235 },
};
const found = (picture: Picture) => {
  const grid = findGrid(picture);
  const ink = grid?.boxes.filter(({ lines }) => lines.length > 0);
  return {
    size: grid && `${grid.rows}x${grid.columns}`,
    ink: ink?.map(({ row, column }): [number, number] => [row, column]),
  };
};
const right = { size: '5x7', ink: sheet.ink };
const turned = (x: number, y: number): [number, number] => [x + y * 0.12 - 20, y - x * 0.09 + 90];

describe('finding the boxes of a table in a picture', () => {
  test('a straight page', () => expect(found(draw(sheet))).toEqual(right));
  test('a page at an angle', () => expect(found(draw(sheet, turned))).toEqual(right));
  test('a page seen from one side, that bends a little', () => {
    const lean = (x: number, y: number): [number, number] => {
      const far = 1 + x / 4000;
      return [x / far + 30, (y + 8 * Math.sin(x / 260)) / far + x * 0.05];
    };
    expect(found(draw(sheet, lean))).toEqual(right);
  });
  test('faint lines', () => expect(found(draw({ ...sheet, line: 218 }, turned))).toEqual(right));
  test('a dark page with white writing', () => {
    const picture = draw({ ...sheet, line: 200, paper: 40 }, turned);
    expect(found(picture)).toEqual(right);
    expect(
      findGrid(picture)!
        .boxes.flatMap((box) => box.lines)
        .every((line) => line.light),
    ).toBe(true);
  });
  test('a heading across the top of several columns', () => {
    const picture = draw(
      { ...sheet, ink: [[0, 3], ...sheet.ink.filter(([row]) => row > 0)] },
      undefined,
      (row, column) => row === 0 && column > 1 && column < 7,
    );
    const grid = findGrid(picture)!;
    expect(grid.boxes.filter(({ row }) => row === 0)).toHaveLength(2);
  });
  test('says where the table starts', () => {
    expect(findGrid(draw(sheet))!.top).toBeGreaterThan(140);
    expect(findGrid(draw(sheet))!.top).toBeLessThan(160);
  });
  test('a blank page, and one tiny picture', () => {
    const blank = (width: number, height: number) =>
      findGrid({ width, height, grey: new Uint8Array(width * height).fill(200) });
    expect(blank(600, 400)).toBeNull();
    expect(blank(3, 2)).toBeNull();
  });
});

describe('a page with no lines', () => {
  const line = (y: number, ...parts: [string, number][]): Word[] =>
    parts.map(([text, x0]) => ({ text, x0, x1: x0 + text.length * 10, y0: y, y1: y + 18 }));
  const words = [
    ...line(10, ['Week', 20], ['commencing', 66], ['4', 172], ['January', 188], ['2027', 264]),
    ...line(60, ['Mon', 200], ['Tue', 300], ['Wed', 400]),
    ...line(100, ['Amy', 20], ['Example', 56], ['E', 210], ['N', 411]),
    // Not quite level.
    ...line(136, ['Ben', 20]),
    ...line(140, ['LD', 303], ['OFF', 398]),
  ];
  test('puts each word in its row and column', () => {
    expect(tableFromWords(words).slice(1)).toEqual([
      ['', 'Mon', 'Tue', 'Wed'],
      ['Amy Example', 'E', '', 'N'],
      ['Ben', '', 'LD', 'OFF'],
    ]);
  });
  test('which makes a rota', () => {
    const rota = readTable(tableFromWords(words), { today: '2027-01-01' });
    expect(rota).toMatchObject({ first: '2027-01-04', last: '2027-01-06' });
    expect(rota!.people.map(({ name }) => name)).toEqual(['Amy Example', 'Ben']);
  });
  test('nothing on the page', () => expect(tableFromWords([])).toEqual([]));
});

test('takes away what is left of the lines of a table', () => {
  expect(
    [
      '| LD',
      '1 |',
      '—— |',
      '_ |',
      '-',
      '—',
      'SI',
      'S|',
      '07:30-15:00 |',
      'SI /',
      '/ Name',
      '4 / 1',
      '/',
    ].map(tidyReading),
  ).toEqual([
    ...['LD', '1', '', '', '-', '—', 'SI', 'S|', '07:30-15:00', 'SI', 'Name', '4 / 1', '/'],
  ]);
});
