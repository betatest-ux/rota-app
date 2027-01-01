import type { Sql } from '@/db/sql';
import { type CopyFolder, listCopies } from '@/services/backup/copies';

/** Long enough for a picture added to a shift that has not been saved yet. */
const PATIENCE = 24 * 60 * 60_000;
/** Names start with the time they were added. See `newPictureName`. */
const addedAt = (file: string) => Number(/^(\d{13})-/.exec(file)?.[1] ?? 0);
export const newPictureName = (now: number, random: string) => `${now}-${random}.jpg`;

/** In the rota, or in a step that undo or redo could bring back. */
const inUse = (db: Sql) =>
  db
    .getAllSync<{ file: string | null }>(
      `SELECT file FROM attachment
       UNION SELECT json_extract(before, '$.file') FROM change_log WHERE table_name = 'attachment'
       UNION SELECT json_extract(after, '$.file') FROM change_log WHERE table_name = 'attachment'`,
    )
    .map((row) => row.file);

/**
 * Picture files that nothing uses any more: not the rota, not undo, and not any copy of the rota.
 * If a copy cannot be read, nothing is unused, because a picture cannot be got back.
 */
export function unusedPictures(options: {
  files: string[];
  sql: Sql;
  copies: CopyFolder;
  openCopy: (path: string) => Sql;
  now: number;
}): string[] {
  const { files, sql, copies, openCopy, now } = options;
  let unused = files.filter((file) => now - addedAt(file) > PATIENCE);
  const keep = (names: (string | null)[]) => {
    const used = new Set(names);
    unused = unused.filter((file) => !used.has(file));
  };
  keep(inUse(sql));
  for (const { file } of listCopies(copies)) {
    if (unused.length === 0) break;
    const copy = openCopy(copies.path(file));
    try {
      keep(inUse(copy));
    } finally {
      copy.closeSync();
    }
  }
  return unused;
}
