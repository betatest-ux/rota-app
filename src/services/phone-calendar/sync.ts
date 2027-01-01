import type { Store } from '@/db/store';
import { resolveDuty } from '@/domain/shifts/duty';
import { toMinute, wallClock } from '@/domain/time/london';
import { addDays } from '@/domain/time/periods';
import { t } from '@/i18n/en-GB';
import { isOn } from '@/services/calendar/days';
import type { CalendarPort, NewEvent, PhoneCalendar, PhoneEvent } from '@/services/phone/types';

/** What other people see. "Work" keeps the kind of shift private. */
export type ShownAs = 'work' | 'name';
export type Share = { calendar: PhoneCalendar; shownAs: ShownAs };

const BACK = 31;
const AHEAD = 365;
const MS = 60_000;

/**
 * Written in each event's notes. It is how the app finds its own events again, even on a new
 * phone, so they are changed instead of added twice and nobody else's are ever touched.
 */
const mark = (id: string) => `rota-ref:${id}`;
export const refOf = ({ notes }: Pick<PhoneEvent, 'notes'>): string | null =>
  /rota-ref:([\w:.-]+)/.exec(notes)?.[1] ?? null;

/** The same calendar as before. An id alone could be somebody else's calendar on a new phone. */
export const isSame = (a: PhoneCalendar, b: PhoneCalendar) =>
  a.id === b.id && a.title === b.title && a.account === b.account;

export const syncRange = (now: number) => {
  const today = wallClock(Math.floor(now / MS)).date;
  return { first: addDays(today, -BACK), last: addDays(today, AHEAD) };
};

function wantedEvents(store: Store, shownAs: ShownAs, first: string, last: string) {
  const types = new Map(store.shiftTypes().map(({ id, name }) => [id, name]));
  return new Map(
    store
      .shiftsBetween(first, last)
      .filter(({ status }) => isOn(status))
      .map((shift): [string, NewEvent] => {
        const { start, end } = resolveDuty(shift);
        const name = types.get(shift.shiftTypeId ?? '') ?? t.calendar.shift;
        return [
          shift.id,
          {
            title: shownAs === 'work' ? t.calendars.work : name,
            notes: `${t.calendars.madeBy}\n${mark(shift.id)}`,
            ...{ start: start * MS, end: end * MS },
          },
        ];
      }),
  );
}
const startOf = (date: string) => toMinute(date, '00:00') * MS;
async function ownEvents(port: CalendarPort, id: string, first: string, last: string) {
  const [from, to] = [startOf(first), startOf(addDays(last, 1))];
  return (await port.events(id, from, to)).filter(
    // One that started before is still going on, and belongs to the days before these.
    (event) => refOf(event) !== null && event.start >= from && event.start < to,
  );
}

/** Puts the shifts in the calendar, and changes or removes the app's own events to match. */
export async function syncShifts(
  store: Store,
  port: CalendarPort,
  { share, now }: { share: Share; now: number },
): Promise<void> {
  const { first, last } = syncRange(now);
  const { id } = share.calendar;
  const wanted = wantedEvents(store, share.shownAs, first, last);
  for (const event of await ownEvents(port, id, first, last)) {
    const ref = refOf(event)!;
    const right = wanted.get(ref);
    // Taken off the list, so a second event for the same shift is removed.
    wanted.delete(ref);
    if (!right) await port.remove(id, event.id);
    else if (event.title !== right.title || event.start !== right.start || event.end !== right.end)
      await port.change(id, event.id, right);
  }
  for (const event of wanted.values()) await port.add(id, event);
}

/** Takes out everything the app put in, and nothing else. */
export async function removeShifts(port: CalendarPort, calendar: PhoneCalendar, now: number) {
  const today = wallClock(Math.floor(now / MS)).date;
  // iPhones look through four years at most.
  const own = await ownEvents(port, calendar.id, addDays(today, -700), addDays(today, 700));
  for (const event of own) await port.remove(calendar.id, event.id);
}

export type OtherEvent = {
  key: string;
  title: string;
  /** Null when it lasts all day. */
  times: string | null;
  colour: string;
};
/** Events from other calendars for each day, leaving out the shifts the app put there itself. */
export function eventsByDay(events: PhoneEvent[]): Map<string, OtherEvent[]> {
  const days = new Map<string, OtherEvent[]>();
  for (const event of [...events].sort((a, b) => a.start - b.start)) {
    if (refOf(event) !== null) continue;
    const from = wallClock(Math.floor(event.start / MS));
    // One that ends at midnight is not on the next day too.
    const to = wallClock(Math.floor(Math.max(event.start, event.end - 1) / MS)).date;
    const { first, last } = event.days ?? { first: from.date, last: to };
    const end = wallClock(Math.floor(event.end / MS)).time;
    for (let date = first, i = 0; date <= last && i < 400; date = addDays(date, 1), i++) {
      const list = days.get(date) ?? [];
      list.push({
        ...{ key: `${event.id} ${event.start}`, title: event.title, colour: event.colour },
        times:
          event.days || (date !== first && date !== last)
            ? null
            : t.dates.clockRange(
                date === first ? from.time : '00:00',
                date === last ? end : '24:00',
              ),
      });
      days.set(date, list);
    }
  }
  return days;
}
