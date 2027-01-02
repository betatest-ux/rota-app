import { strFromU8 } from 'fflate';

import type { Store } from '@/db/store';
import { type Busy, type Snapshot, readSnapshot, writeSnapshot } from '@/domain/share/snapshot';
import { resolveDuty } from '@/domain/shifts/duty';
import { toMinute } from '@/domain/time/london';
import { addDays } from '@/domain/time/periods';
import type { NewId } from '@/services/calendar/actions';
import { isOn } from '@/services/calendar/days';
import { actualDuty } from '@/services/hours/hours';
import type { PageReader } from '@/services/import/read-page';
import { isSame } from '@/services/phone-calendar/sync';
import type { CalendarPort, PhoneCalendar } from '@/services/phone/types';

/** A code has to be easy to scan. A file can hold a whole year. */
export const CODE_DAYS = 91;
export const FILE_DAYS = 366;

/** When you are at work, in every job. */
export function myBusy(store: Store, from: string, to: string): Busy[] {
  return store
    .shiftsBetween(addDays(from, -3), to)
    .filter(({ status }) => isOn(status))
    .map((shift) => {
      const { start, end } = resolveDuty(actualDuty(shift));
      return { start, end };
    });
}
export const mySnapshot = (store: Store, name: string, from: string, days: number): string => {
  const to = addDays(from, days - 1);
  return writeSnapshot({ name, from, to, busy: myBusy(store, from, to) });
};

export type OtherPerson = Snapshot & { id: string };
export const readPeople = (store: Store): OtherPerson[] =>
  store.otherRotas().flatMap(({ id, name, snapshot }) => {
    const read = readSnapshot(snapshot);
    return read ? [{ ...read, id, name }] : [];
  });
/** A new one from the same person takes the place of the old one. Null if it is not a rota. */
export function addPerson(store: Store, newId: NewId, text: string, noName: string) {
  const read = readSnapshot(text);
  if (!read) return null;
  const name = read.name || noName;
  const before = store.otherRotas().find((each) => each.name === name);
  const row = { id: before?.id ?? newId(), name, snapshot: text.trim() };
  store.change('otherRota', () => store.save('other_rota', row));
  return row;
}
export const removePerson = (store: Store, id: string) =>
  store.change('otherRota', () => store.remove('other_rota', id));

/** The text in a code in a picture, or null. */
export async function scan(reader: PageReader, url: string): Promise<string | null> {
  try {
    await reader.openAsync(url, 0, 400);
    return await reader.codeAsync();
  } finally {
    reader.close();
  }
}
/** A file somebody sent. It may be a picture of a code instead. */
export async function openSent(
  reader: PageReader,
  url: string,
  bytes: Uint8Array,
): Promise<string | null> {
  const text = strFromU8(bytes.subarray(0, 20_000), true);
  return readSnapshot(text) ? text : scan(reader, url).catch(() => null);
}

export type CalendarPerson = { calendar: PhoneCalendar; id: string; busy: Busy[] };
export async function readCalendarPeople(
  port: CalendarPort,
  wanted: PhoneCalendar[],
  from: string,
  to: string,
): Promise<CalendarPerson[]> {
  if (wanted.length === 0 || !(await port.allowed())) return [];
  const first = toMinute(addDays(from, -3), '00:00') * 60_000;
  const last = toMinute(addDays(to, 1), '00:00') * 60_000;
  const listed = await port.list();
  return Promise.all(
    wanted.flatMap((calendar) => {
      const found = listed.find((each) => isSame(each, calendar));
      if (!found) return [];
      return [
        port.events(found.id, first, last).then((events) => ({
          ...{ calendar, id: `calendar ${calendar.title} ${calendar.account}` },
          busy: events
            .filter(({ days }) => days === null)
            .map(({ start, end }) => ({
              ...{ start: Math.floor(start / 60_000), end: Math.ceil(end / 60_000) },
            })),
        })),
      ];
    }),
  );
}
