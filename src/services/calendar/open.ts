import { installTriggers } from '@/db/changes';
import { NewerVersionError, migrate } from '@/db/migrations';
import type { Sql } from '@/db/sql';
import { type CopyFolder, isHealthy, takeCopy } from '@/services/backup/copies';
import { BackupError } from '@/services/backup/errors';

/** Why the rota could not be opened. Each has its own screen wording in src/i18n. */
export type OpenProblem = 'damaged' | 'newerVersion' | 'noCopy' | 'failed';
export type Opened = { sql: Sql } | { problem: OpenProblem };

/** Opens the rota, checks it and brings it up to date. On any problem the file is left as it was. */
export function openCalendar(open: () => Sql, copies: CopyFolder, now: () => number): Opened {
  let sql: Sql | undefined;
  let healthy = false;
  try {
    sql = open();
    healthy = isHealthy(sql);
    if (!healthy) throw new Error('Damaged');
    // One file, always complete, so a phone backup can never catch it half written.
    sql.execSync('PRAGMA journal_mode = DELETE; PRAGMA synchronous = FULL;');
    const db = sql;
    migrate(db, {
      beforeChange: (from) => {
        if (from > 0) takeCopy(db, copies, 'update', now());
      },
    });
    sql.execSync('PRAGMA foreign_keys = ON');
    installTriggers(sql);
    return { sql };
  } catch (error) {
    try {
      sql?.closeSync();
    } catch {
      // It is already unusable, and the first problem is the one worth showing.
    }
    if (!healthy) return { problem: 'damaged' };
    if (error instanceof NewerVersionError) return { problem: 'newerVersion' };
    if (error instanceof BackupError) return { problem: 'noCopy' };
    return { problem: 'failed' };
  }
}
