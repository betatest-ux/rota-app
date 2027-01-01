import type { Bell } from '@/services/phone/types';

import type { Notice } from './reminders';

/** AlarmKit has a limit that Apple does not publish. Later ones wait as notifications. */
export const MOST_ALARMS = 20;

/** Makes the phone's list match ours: cancels what is no longer wanted, and adds what is new. */
export async function setNotices(
  notices: Notice[],
  phone: { notices: Bell; alarms: Bell | null; idFor: (key: string) => Promise<string> },
): Promise<void> {
  const { alarms } = phone;
  const wanted = await Promise.all(
    notices.map(async (notice) => ({ notice, id: await phone.idFor(notice.key) })),
  );
  const ids = new Set(wanted.map(({ id }) => id));
  const inBell = new Set(await phone.notices.waiting());
  const inAlarms = new Set(alarms ? await alarms.waiting() : []);
  for (const id of inBell) if (!ids.has(id)) await phone.notices.cancel(id);
  for (const id of inAlarms) if (!ids.has(id)) await alarms!.cancel(id);

  let room = MOST_ALARMS;
  for (const { id, notice } of wanted) {
    if (alarms && notice.loud && room > 0) {
      let set = inAlarms.has(id);
      if (!set) {
        try {
          await alarms.set(id, notice);
          set = true;
        } catch {
          // Full, or not allowed any more. A notification is better than nothing.
          room = 0;
        }
      }
      if (set) {
        room--;
        if (inBell.has(id)) await phone.notices.cancel(id);
        continue;
      }
    }
    if (!inBell.has(id)) await phone.notices.set(id, notice);
  }
}
