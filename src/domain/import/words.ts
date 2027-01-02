import type { Table } from './table';

/** A word on the page, with the place it was found. */
export type Word = { text: string; x0: number; y0: number; x1: number; y1: number };

const middle = (numbers: number[]) => [...numbers].sort((a, b) => a - b)[numbers.length >> 1] ?? 0;

/** Takes away what is left of the lines of a table: "| LD", "—— |". A dash by itself is kept. */
export const tidyReading = (text: string) =>
  text
    .replace(/(^|\s)(?:[|_\\\]}—]{2,}|[|_\\\]}])(?=\s|$)/g, ' ')
    // A slash is only left over at the edges. "4 / 1" is a date.
    .replace(/^\s*\/\s|\s\/\s*$/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Puts words into rows and columns by where they are, for a page whose table has no lines. */
export function tableFromWords(words: Word[]): Table {
  const tall = middle(words.map(({ y0, y1 }) => y1 - y0));
  const rows: { y: number; words: Word[] }[] = [];
  for (const word of [...words].sort((a, b) => a.y0 + a.y1 - b.y0 - b.y1)) {
    const y = (word.y0 + word.y1) / 2;
    const last = rows.at(-1);
    if (last && y - last.y < tall * 0.6) {
      last.words.push(word);
      last.y = middle(last.words.map(({ y0, y1 }) => (y0 + y1) / 2));
    } else rows.push({ y, words: [word] });
  }
  // Words with a small space between them belong together.
  const cells = rows.map(({ words: own }) => {
    const joined: Word[] = [];
    for (const word of own.sort((a, b) => a.x0 - b.x0)) {
      const last = joined.at(-1);
      if (last && word.x0 - last.x1 < tall * 0.9)
        joined[joined.length - 1] = { ...last, text: `${last.text} ${word.text}`, x1: word.x1 };
      else joined.push(word);
    }
    return joined;
  });
  // Cells above or below one another are a column. A title can go across several, so it is not used.
  const columns: { x0: number; x1: number }[] = [];
  const most = Math.max(0, ...cells.map((row) => row.length));
  cells
    .filter((row) => row.length >= Math.max(2, most * 0.4))
    .flat()
    .sort((a, b) => a.x0 - b.x0)
    .forEach(({ x0, x1 }) => {
      const last = columns.at(-1);
      if (last && x0 < last.x1) last.x1 = Math.max(last.x1, x1);
      else columns.push({ x0, x1 });
    });
  return cells.map((row) => {
    const line = columns.map(() => '');
    for (const { text, x0, x1 } of row) {
      const centre = (x0 + x1) / 2;
      const away = columns.map((column) => Math.max(column.x0 - centre, centre - column.x1, 0));
      const at = Math.max(0, away.indexOf(Math.min(...away)));
      line[at] = line[at] ? `${line[at]} ${text}` : text;
    }
    return line;
  });
}
