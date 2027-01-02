import { strFromU8, unzipSync } from 'fflate';

import { type Sheet, readSpreadsheet, spreadsheetPart } from '@/domain/import/xlsx';

/** A spreadsheet is a zip, and a small one can unpack to something huge. */
const BIGGEST = 30_000_000;

/** Every sheet of an Excel file, or null if it is not one. */
export function openSpreadsheet(file: Uint8Array): Sheet[] | null {
  let size = 0;
  try {
    const parts = unzipSync(file, {
      filter: ({ name, originalSize }) => {
        if (!spreadsheetPart.test(name)) return false;
        size += originalSize;
        if (size > BIGGEST) throw new RangeError('Too big');
        return true;
      },
    });
    return readSpreadsheet(
      Object.fromEntries(Object.entries(parts).map(([name, bytes]) => [name, strFromU8(bytes)])),
    );
  } catch {
    return null;
  }
}
