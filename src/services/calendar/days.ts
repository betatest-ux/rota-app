import type { ShiftStatus } from '@/db/schema';
import type { Row, Store } from '@/db/store';
import { dateOf, dayNumber } from '@/domain/calendar/grid';
import { type Duty, findClashesQuickly } from '@/domain/shifts/duty';
import { type Nation, bankHolidaysOn } from '@/rules';

export type Shift = Row<'shift'>;
export type Appointment = Row<'appointment'>;
export type Day = {
  date: string;
  shifts: Shift[];
  appointments: Appointment[];
  /** The bank holiday's name. */
  holiday: string | null;
  /** Shifts that overlap another one, in any job. */
  clashes: string[];
  /** Different whenever something on the day has changed, so that only that day is drawn again. */
  key: string;
};

/** Whether you are meant to be at work, so it can clash and comes up as the next shift. */
export const isOn = (status: ShiftStatus) => status === 'planned' || status === 'worked';
const asDuty = ({ id, jobId, date, segments, actualSegments }: Shift): Duty => ({
  ...{ id, jobId, date, segments: actualSegments ?? segments },
});

export function holidayOn(nations: Nation[], date: string): string | null {
  for (const nation of nations) {
    const found = bankHolidaysOn(nation, date);
    const holiday = found.known && found.rule.holidays.find((each) => each.date === date);
    if (holiday) return holiday.title;
  }
  return null;
}
/** Where the jobs are. People on a border can have bank holidays from both sides. */
export const nationsOf = (jobs: Row<'job'>[]): Nation[] => [
  ...new Set(jobs.map(({ nation }) => nation)),
];

/** Every day from one date to another, with everything to draw on it. */
export function readDays(store: Store, from: string, to: string): Day[] {
  const first = dayNumber(from);
  const nations = nationsOf(store.jobs());
  // A long duty from a few days before can still be going on.
  const shifts = store.shiftsBetween(dateOf(first - 3), dateOf(dayNumber(to) + 3));
  const clashes = new Set(
    findClashesQuickly(shifts.filter(({ status }) => isOn(status)).map(asDuty)).flatMap((clash) => [
      ...[clash.first, clash.second],
    ]),
  );
  const byDate = new Map<string, Shift[]>();
  for (const shift of shifts) {
    const list = byDate.get(shift.date);
    if (list) list.push(shift);
    else byDate.set(shift.date, [shift]);
  }
  const appointments = store.appointmentsBetween(from, to);
  return Array.from({ length: dayNumber(to) - first + 1 }, (_, i) => {
    const date = dateOf(first + i);
    const own = (byDate.get(date) ?? []).sort((a, b) =>
      a.segments[0]!.start.localeCompare(b.segments[0]!.start),
    );
    const events = appointments.filter((each) => each.startDate <= date && date <= each.endDate);
    const clashing = own.filter(({ id }) => clashes.has(id)).map(({ id }) => id);
    return {
      ...{ date, shifts: own, appointments: events, holiday: holidayOn(nations, date) },
      clashes: clashing,
      key: [...own, ...events].map((row) => row.id + row.updatedAt).join() + clashing.join(),
    };
  });
}
/** Only days with something on them. */
export const isBusy = (day: Day) =>
  day.shifts.length > 0 || day.appointments.length > 0 || day.holiday !== null;
