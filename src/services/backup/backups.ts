import { changeMark } from '@/db/changes';
import {
  type Contents,
  type Summary,
  bringUpToDate,
  readContents,
  replaceContents,
  summarise,
} from '@/db/contents';
import { getState, setState } from '@/services/backup/device-state';
import { type Comparison, compareContents, mergeContents } from '@/db/merge';
import { NewerVersionError } from '@/db/migrations';
import { wallClock } from '@/domain/time/london';
import type { Sql } from '@/db/sql';
import {
  type Copy,
  type CopyFolder,
  type CopyReason,
  isHealthy,
  listCopies,
  takeCopy,
} from '@/services/backup/copies';
import { BackupError } from '@/services/backup/errors';
import { type Crypto, type Picture, makeKey, pack, unpack } from '@/services/backup/format';

export type PictureFolder = {
  read(name: string): Promise<Uint8Array | null>;
  has(name: string): boolean;
  write(name: string, bytes: Uint8Array): void;
  remove(name: string): void;
};
/** A file the user chose, perhaps in their own cloud storage. Written by modules/backup-file. */
export type ChosenFile = {
  /** Asks where to save. Null if the user changes their mind. */
  create(name: string, bytes: Uint8Array): Promise<{ target: string; name: string } | null>;
  /**
   * Writes, then reads it back to be sure. Resolves to the target to use next time, which an
   * iPhone may change. Rejects with a BackupError.
   */
  write(target: string, bytes: Uint8Array): Promise<string>;
};
export type BackupSetup = {
  sql: Sql;
  now: () => number;
  crypto: Crypto;
  /** A new, empty database in memory. */
  openSpare: () => Sql;
  openCopy: (path: string) => Sql;
  copies: CopyFolder;
  pictures: PictureFolder;
  chosenFile: ChosenFile;
};

/** What the user sees before deciding. Nothing has been changed yet. */
export type Preview = {
  savedAt: number;
  summary: Summary;
  current: Summary;
  replace: Comparison;
  merge: Comparison;
  /** For `restore`. */
  contents: Contents;
  pictures: Picture[];
};

/**
 * The time makes every name different. Otherwise someone with a new phone could choose the same
 * place before restoring, and replace their only backup with an empty rota.
 */
export function backupName(at: number): string {
  const { date, time } = wallClock(Math.floor(at / 60_000));
  const seconds = String(Math.floor(at / 1000) % 60).padStart(2, '0');
  return `My Shift Work Calendar ${date} at ${time.replace(':', '.')}.${seconds}.backup`;
}
const DAY = 86_400_000;
const REMIND_AFTER = 30 * DAY;

export function createBackups(setup: BackupSetup) {
  const { sql, now, crypto, copies, pictures, chosenFile } = setup;

  async function makeFile(): Promise<{ bytes: Uint8Array; mark: number }> {
    // Read together, before anything slow, so the file is one moment in time.
    const mark = changeMark(sql);
    const contents = readContents(sql);
    const key = getState(sql, 'backup.key') ?? undefined;
    const names = new Set(
      sql.getAllSync<{ file: string }>('SELECT file FROM attachment').map((row) => row.file),
    );
    const found: Picture[] = [];
    for (const name of names) {
      const bytes = await pictures.read(name);
      if (bytes) found.push({ name, bytes });
    }
    const bytes = await pack(crypto, { savedAt: now(), contents, pictures: found }, key);
    return { bytes, mark };
  }

  function preview(savedAt: number, untrusted: Contents, found: Picture[]): Preview {
    const spare = setup.openSpare();
    let contents: Contents;
    try {
      contents = bringUpToDate(spare, untrusted);
    } catch (error) {
      if (error instanceof NewerVersionError) throw new BackupError('newerVersion', error);
      throw new BackupError('damaged', error);
    } finally {
      spare.closeSync();
    }
    const mine = readContents(sql);
    return {
      savedAt,
      summary: summarise(contents),
      current: summarise(mine),
      replace: compareContents(mine, contents),
      merge: mergeContents(mine, contents).comparison,
      contents,
      pictures: found,
    };
  }

  const problemOf = (error: unknown) =>
    error instanceof BackupError ? error : new BackupError('notSaved', error);
  const noteSaved = (mark: number) => {
    setState(sql, 'backup.saved', { at: now(), mark });
    setState(sql, 'backup.failed', null);
  };
  const noteFailed = (error: unknown): BackupError => {
    const problem = problemOf(error);
    // Keep the time it first went wrong, for "Not backed up since...".
    const at = getState(sql, 'backup.failed')?.at ?? now();
    setState(sql, 'backup.failed', { at, problem: problem.problem });
    return problem;
  };

  async function updateFile(): Promise<void> {
    const file = getState(sql, 'backup.file');
    if (!file) return;
    try {
      const { bytes, mark } = await makeFile();
      const target = await chosenFile.write(file.target, bytes);
      // The user may have chosen another file while this one was being written.
      if (getState(sql, 'backup.file')?.target !== file.target) return;
      if (target !== file.target) setState(sql, 'backup.file', { ...file, target });
      noteSaved(mark);
    } catch (error) {
      throw noteFailed(error);
    }
  }
  /** Two at once could each write half of the same file. */
  let running: Promise<void> = Promise.resolve();
  const queue = <T>(work: () => Promise<T>): Promise<T> => {
    const result = running.then(work);
    running = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  };

  const isOutOfDate = () => getState(sql, 'backup.saved')?.mark !== changeMark(sql);

  return {
    /** For sharing a copy by hand. The app cannot tell whether it was really kept. */
    makeFile: async () => (await makeFile()).bytes,

    /**
     * Asks where to keep the backup file. False if the user changes their mind. Not queued: the
     * user can take as long as they like, and it is a different file from the one being updated.
     */
    async chooseFile(): Promise<boolean> {
      const { bytes, mark } = await makeFile();
      const file = await chosenFile.create(backupName(now()), bytes);
      if (!file) return false;
      setState(sql, 'backup.file', file);
      noteSaved(mark);
      return true;
    },
    stopUsingFile: () => {
      setState(sql, 'backup.file', null);
      setState(sql, 'backup.failed', null);
    },
    /** Saves to the chosen file, if there is one. */
    updateFile: () => queue(updateFile),
    /** The same, but only if something has changed. Never throws: the status shows problems. */
    updateFileIfNeeded: () =>
      queue(async () => {
        if (isOutOfDate() || getState(sql, 'backup.failed')) await updateFile();
      }).catch(() => undefined),

    /** Null takes the passphrase away. The passphrase itself is never stored. */
    async setPassphrase(passphrase: string | null): Promise<void> {
      const key = passphrase === null ? null : await makeKey(crypto, passphrase);
      setState(sql, 'backup.key', key);
      // The file still has the old passphrase, or none.
      const saved = getState(sql, 'backup.saved');
      if (saved) setState(sql, 'backup.saved', { ...saved, mark: -1 });
    },

    status() {
      const saved = getState(sql, 'backup.saved');
      const failed = getState(sql, 'backup.failed');
      const closed = getState(sql, 'backup.reminderClosed');
      const first = sql.getFirstSync<{ at: number | null }>(
        'SELECT min(updated_at) AS at FROM job',
      );
      const since = Math.max(saved?.at ?? 0, closed?.at ?? 0) || first?.at;
      return {
        fileName: getState(sql, 'backup.file')?.name ?? null,
        hasPassphrase: getState(sql, 'backup.key') !== null,
        savedAt: saved?.at ?? null,
        outOfDate: isOutOfDate(),
        failed,
        /** One gentle nudge, and no more for 30 days once it is closed. */
        remind: isOutOfDate() && !!since && now() - since >= REMIND_AFTER,
      };
    },
    closeReminder: () => setState(sql, 'backup.reminderClosed', { at: now() }),

    /** Reads and checks a whole file. Throws a BackupError, having changed nothing. */
    async open(file: Uint8Array, passphrase?: string): Promise<Preview> {
      const { savedAt, contents, pictures: found } = await unpack(crypto, file, passphrase);
      return preview(savedAt, contents, found);
    },
    openCopy({ file, at }: Copy): Preview {
      let copy: Sql | undefined;
      let contents: Contents;
      try {
        copy = setup.openCopy(copies.path(file));
        if (!isHealthy(copy)) throw new Error('Damaged');
        contents = readContents(copy);
      } catch (error) {
        throw new BackupError('damaged', error);
      } finally {
        copy?.closeSync();
      }
      return preview(at, contents, []);
    },

    /** Takes a safety copy first. If anything goes wrong, the rota is exactly as it was. */
    restore(chosen: Preview, how: 'replace' | 'merge'): void {
      takeCopy(sql, copies, 'restore', now());
      const added = chosen.pictures.filter(({ name }) => !pictures.has(name));
      try {
        for (const { name, bytes } of added) pictures.write(name, bytes);
        const contents =
          how === 'merge'
            ? mergeContents(readContents(sql), chosen.contents).contents
            : chosen.contents;
        replaceContents(sql, contents, now());
      } catch (error) {
        for (const { name } of added) if (pictures.has(name)) pictures.remove(name);
        throw problemOf(error);
      }
    },

    copies: () => listCopies(copies),
    takeCopy: (reason: CopyReason) => takeCopy(sql, copies, reason, now()),
  };
}
export type Backups = ReturnType<typeof createBackups>;
