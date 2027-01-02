import type { Sql } from '@/db/sql';
import type { BackupKey } from '@/services/backup/format';
import type { BackupProblem } from '@/services/backup/errors';
import type { Share } from '@/services/phone-calendar/sync';
import type { PhoneCalendar } from '@/services/phone/types';

/** Facts about this phone only, so they are never in a backup file. */
export type DeviceState = {
  'backup.file': { target: string; name: string };
  'backup.key': BackupKey;
  /** `mark` is the rota's change mark at the time. A different one now means it is out of date. */
  'backup.saved': { at: number; mark: number };
  'backup.failed': { at: number; problem: BackupProblem };
  'backup.reminderClosed': { at: number };
  'calendar.share': Share;
  'calendar.shown': PhoneCalendar[];
  /** Calendars other people share with this phone, for finding days off together. */
  'calendar.people': PhoneCalendar[];
  /** Here and not in the rota, so a backup never locks somebody out of a new phone. */
  lock: { on: true };
  /** Google's consent form has been used, so there has to be a way back to it. */
  'ads.consent': { once: true };
  /** The user knows that this phone cannot get newer versions. */
  'update.tooOld': { once: true };
};

export function getState<K extends keyof DeviceState>(db: Sql, id: K): DeviceState[K] | null {
  const row = db.getFirstSync<{ value: string }>('SELECT value FROM device_state WHERE id = ?', id);
  return row && (JSON.parse(row.value) as DeviceState[K]);
}

export function setState<K extends keyof DeviceState>(
  db: Sql,
  id: K,
  value: DeviceState[K] | null,
): void {
  if (value === null) db.runSync('DELETE FROM device_state WHERE id = ?', id);
  else {
    db.runSync(
      'INSERT OR REPLACE INTO device_state (id, value) VALUES (?, ?)',
      id,
      JSON.stringify(value),
    );
  }
}
