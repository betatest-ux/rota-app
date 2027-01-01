import { type Sql, numberFrom } from '@/db/sql';
import { BackupError } from '@/services/backup/errors';

/** Why a copy was taken. Each has its own wording in src/i18n. */
export type CopyReason = 'daily' | 'update' | 'restore' | 'import' | 'pattern';
/** How many of each to keep. Separate, so a busy day of edits cannot push out the older ones. */
const KEEP: Record<CopyReason, number> = { daily: 7, update: 3, restore: 3, import: 3, pattern: 3 };
export type Copy = { file: string; at: number; reason: CopyReason };

/** The folder the copies live in. Paths are plain, without `file://`. */
export type CopyFolder = {
  list(): string[];
  path(file: string): string;
  rename(from: string, to: string): void;
  remove(file: string): void;
};

const NAME = /^(\d+)-(daily|update|restore|import|pattern)\.db$/;
const PART = 'unfinished.db';

/** Newest first. */
export const listCopies = (folder: CopyFolder): Copy[] =>
  folder
    .list()
    .flatMap((file) => {
      const [, at, reason] = NAME.exec(file) ?? [];
      return at && reason ? [{ file, at: Number(at), reason: reason as CopyReason }] : [];
    })
    .sort((a, b) => b.at - a.at);

export const isHealthy = (db: Sql) =>
  db.getFirstSync<{ quick_check: string }>('PRAGMA quick_check')?.quick_check === 'ok';

/**
 * Copies the whole database. Throws, leaving older copies alone, if it cannot be done. A damaged
 * database is never copied, or it would in time push out every good copy.
 */
export function takeCopy(db: Sql, folder: CopyFolder, reason: CopyReason, now: number): Copy {
  const copies = listCopies(folder);
  const at = Math.max(now, (copies[0]?.at ?? 0) + 1);
  const file = `${at}-${reason}.db`;
  try {
    if (!isHealthy(db)) throw new Error('The database is damaged');
    if (folder.list().includes(PART)) folder.remove(PART);
    db.runSync('VACUUM INTO ?', folder.path(PART));
    // Only a finished copy gets a real name.
    folder.rename(PART, file);
  } catch (error) {
    throw new BackupError('noCopy', error);
  }
  copies
    .filter((copy) => copy.reason === reason)
    .slice(KEEP[reason] - 1)
    .forEach((copy) => folder.remove(copy.file));
  return { file, at, reason };
}

/** One a day, and none until there is something to lose. */
export function takeDailyCopy(
  db: Sql,
  folder: CopyFolder,
  now: number,
  dateOf: (at: number) => string,
): Copy | null {
  const last = listCopies(folder).find((copy) => copy.reason === 'daily');
  if (last && dateOf(last.at) === dateOf(now)) return null;
  if (numberFrom(db, 'SELECT at FROM change_state') === 0) return null;
  return takeCopy(db, folder, 'daily', now);
}
