import { UNREAD } from '@/domain/import/cells';
import { findGrid } from '@/domain/import/boxes';
import { readPartDate, type PartDate } from '@/domain/import/dates';
import { type FoundRota, type Table, readTable } from '@/domain/import/table';
import { type Word, tableFromWords, tidyReading } from '@/domain/import/words';

/** The phone's own text reader. One page is open at a time. */
export type PageReader = {
  openAsync(
    url: string,
    page: number,
    longest: number,
  ): Promise<{
    pages: number;
    width: number;
    height: number;
    small: { width: number; height: number; grey: Uint8Array };
  }>;
  readAsync(lines: { quad: number[]; light: boolean }[]): Promise<string[]>;
  wordsAsync(): Promise<Word[]>;
  codeAsync(): Promise<string | null>;
  close(): void;
};

/** Long enough to find the lines of a table, and small enough to do it quickly. */
const LONGEST = 1800;

/** Reads the rota on a page. Null if there is no rota on it that the app can find. */
export async function readPage(
  reader: PageReader,
  url: string,
  page: number,
  today: string,
): Promise<{ pages: number; rota: FoundRota | null }> {
  const { pages, width, small } = await reader.openAsync(url, page, LONGEST);
  const grid = findGrid(small);
  let words: Word[] | null = null;
  /** The dates are often above the table, such as "Week commencing 4 January". */
  const heading = async (bottom: number): Promise<PartDate | undefined> => {
    words ??= await reader.wordsAsync();
    const above = tableFromWords(words.filter((word) => word.y1 < bottom));
    const parts = above.flatMap((row) => readPartDate(row.join(' ').trim())?.part ?? []);
    return parts.find(({ month }) => month !== undefined);
  };
  if (grid) {
    const scale = width / small.width;
    const places = grid.boxes.flatMap((box) => box.lines.map((line) => ({ box, line })));
    const texts = await reader.readAsync(
      places.map(({ line }) => ({
        quad: line.quad.map((value) => value * scale),
        light: line.light,
      })),
    );
    const table: Table = Array.from({ length: grid.rows }, () =>
      Array.from({ length: grid.columns }, () => ''),
    );
    places.forEach(({ box }, i) => {
      const row = table[box.row]!;
      row[box.column] = `${row[box.column]} ${tidyReading(texts[i] ?? '')}`.trim();
    });
    // Writing that could not be read must not look like a day with nothing on it.
    places.forEach(({ box }) => (table[box.row]![box.column] ||= UNREAD));
    const rota = readTable(table, { today });
    if (rota?.sure) return { pages, rota };
    const near = await heading(grid.top * scale);
    const better = near ? readTable(table, { today, near }) : null;
    if (better ?? rota) return { pages, rota: better ?? rota };
  }
  words ??= await reader.wordsAsync();
  return { pages, rota: readTable(tableFromWords(words), { today }) };
}
