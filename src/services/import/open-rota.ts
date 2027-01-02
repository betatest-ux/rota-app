import { strFromU8 } from 'fflate';

import { readCalendarFile } from '@/domain/import/ics';
import { type KitRota, readMyKit } from '@/domain/import/my-kit';
import { type FoundRota, joinRotas, readTable } from '@/domain/import/table';
import { readText } from '@/domain/import/text';
import { MAGIC } from '@/services/backup/format';

import { type PageReader, readPage } from './read-page';
import { openSpreadsheet } from './unzip';

/** Why a rota could not be read. Each has its own words in `t.import.problems`. */
export type ImportProblem = 'nothing' | 'oldExcel' | 'otherFile' | 'backup' | 'cannotOpen';
export type Opened =
  | {
      rota: FoundRota;
      kit: KitRota | null;
      /** Events the app could not follow. */ skipped: number;
    }
  | { problem: ImportProblem };

/** A long PDF is probably not a rota, and each page takes a few seconds. */
const MOST_PAGES = 12;
const starts = (bytes: Uint8Array, ...start: number[]) =>
  start.every((byte, i) => bytes[i] === byte);
const found = (rota: FoundRota | null, skipped = 0): Opened =>
  rota ? { rota, kit: null, skipped } : { problem: 'nothing' };

/** Words in UTF-8, or in the older way Excel saves CSV files in the UK. */
function textOf(bytes: Uint8Array): string {
  if (starts(bytes, 0xff, 0xfe)) {
    const letters = Array.from({ length: (bytes.length - 2) >> 1 }, (_, i) =>
      String.fromCharCode(bytes[i * 2 + 2]! | (bytes[i * 2 + 3]! << 8)),
    );
    return letters.join('');
  }
  const text = strFromU8(bytes);
  return (text.includes('\ufffd') ? strFromU8(bytes, true) : text).replace(/^\ufeff/, '');
}

export function openPasted(text: string, today: string): Opened {
  const calendar = readCalendarFile(text, { today });
  return calendar ? found(calendar.rota, calendar.skipped) : found(readText(text, { today }));
}

/** Reads any file it can, by what is in it rather than its name. */
export async function openRota(options: {
  url: string;
  bytes: () => Promise<Uint8Array>;
  reader: PageReader;
  today: string;
  /** So that the screen can say which page it is on. */
  onPage?: (page: number, pages: number) => void;
}): Promise<Opened> {
  const { url, reader, today, onPage } = options;
  const bytes = await options.bytes();
  if (strFromU8(bytes.subarray(0, MAGIC.length), true) === MAGIC) return { problem: 'backup' };
  if (starts(bytes, 0x50, 0x4b)) {
    const sheets = openSpreadsheet(bytes);
    if (!sheets) return { problem: 'otherFile' };
    const rotas = sheets.flatMap(({ name, table }) => {
      // The week is sometimes only in the name of the sheet.
      const rota = readTable([[name], ...table], { today });
      return rota ? [rota] : [];
    });
    return found(joinRotas(rotas));
  }
  if (starts(bytes, 0xd0, 0xcf, 0x11, 0xe0)) return { problem: 'oldExcel' };
  const isText = !bytes.subarray(0, 4000).includes(0) || starts(bytes, 0xff, 0xfe);
  const isPdf = starts(bytes, 0x25, 0x50, 0x44, 0x46);
  const isJpeg = starts(bytes, 0xff, 0xd8);
  if (isText && !isPdf && !isJpeg) {
    const text = textOf(bytes);
    if (text.startsWith('{')) {
      const kit = readMyKit(text);
      if (kit) return { rota: kit.rota, kit, skipped: 0 };
      return { problem: text.includes('sck-my-kit') ? 'nothing' : 'otherFile' };
    }
    return openPasted(text, today);
  }
  try {
    const rotas: FoundRota[] = [];
    for (let page = 0, pages = 1; page < Math.min(pages, MOST_PAGES); page++) {
      onPage?.(page + 1, pages);
      const read = await readPage(reader, url, page, today);
      pages = read.pages;
      if (read.rota) rotas.push(read.rota);
    }
    return found(joinRotas(rotas));
  } catch {
    return { problem: 'cannotOpen' };
  } finally {
    reader.close();
  }
}
