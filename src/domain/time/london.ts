import { Temporal } from 'temporal-polyfill';

export const TIME_ZONE = 'Europe/London';
const MS = 60_000;

/** Which one, when the clocks go back and an hour happens twice. */
export type RepeatedHour = 'earlier' | 'later';

function plain(date: string, time: string): Temporal.PlainDateTime {
  if (/^\d{4}-\d{2}-\d{2}$/.test(date) && /^\d{2}:\d{2}$/.test(time)) {
    try {
      return Temporal.PlainDateTime.from(`${date}T${time}`);
    } catch {
      // Falls through, so a date that cannot exist gives the same error everywhere.
    }
  }
  throw new RangeError(`Not a date and time: ${date} ${time}`);
}

type Day = { start: number; next: string; usual: boolean };
const days = new Map<string, Day>();
/**
 * When a London day starts, and whether it has the usual 24 hours. All but two days a year do, and
 * on those a clock time is simple to work out. Checking a year of shifts is then ten times faster.
 */
function dayOf(date: string): Day {
  const known = days.get(date);
  if (known) return known;
  const midnight = plain(date, '00:00').toZonedDateTime(TIME_ZONE);
  const next = midnight.add({ days: 1 });
  const start = midnight.epochMilliseconds / MS;
  const usual = next.epochMilliseconds / MS - start === 1440;
  const day = { start, usual, next: next.toPlainDate().toString() };
  days.set(date, day);
  return day;
}
const clock = /^([01]\d|2[0-3]):([0-5]\d)$/;
const two = (number: number) => String(number).padStart(2, '0');

/**
 * A London clock time as whole minutes since 1970, so real time can be added and compared.
 * A time in the hour skipped in March moves on an hour, as phones do.
 */
export function toMinute(date: string, time: string, hour: RepeatedHour = 'earlier'): number {
  const numbers = clock.exec(time);
  const day = numbers && dayOf(date);
  if (day?.usual) return day.start + Number(numbers![1]) * 60 + Number(numbers![2]);
  const local = plain(date, time);
  const zoned = local.toZonedDateTime(TIME_ZONE, { disambiguation: 'compatible' });
  if (hour === 'earlier') return zoned.epochMilliseconds / MS;
  const later = local.toZonedDateTime(TIME_ZONE, { disambiguation: 'later' });
  return later.epochMilliseconds / MS;
}

export function wallClock(minute: number): { date: string; time: string } {
  // London is never behind UTC, so it is this date or the next one.
  const utc = new Date(minute * MS).toISOString().slice(0, 10);
  const first = dayOf(utc);
  const date = first.start + 1440 <= minute && first.usual ? first.next : utc;
  const day = dayOf(date);
  const past = minute - day.start;
  if (first.usual && day.usual && past >= 0 && past < 1440)
    return { date, time: `${two(Math.floor(past / 60))}:${two(past % 60)}` };
  const zoned = Temporal.Instant.fromEpochMilliseconds(minute * MS).toZonedDateTimeISO(TIME_ZONE);
  return {
    date: zoned.toPlainDate().toString(),
    time: zoned.toPlainTime().toString({ smallestUnit: 'minute' }),
  };
}

/** Whether a time falls in the hour that is skipped in March or repeated in October. */
export function clockChange(date: string, time: string): 'skipped' | 'repeated' | null {
  if (toMinute(date, time, 'later') !== toMinute(date, time)) return 'repeated';
  return wallClock(toMinute(date, time)).time === time ? null : 'skipped';
}

/**
 * Real minutes between two London clock times. An end at or before the start is the next day.
 * Clock changes are counted, so a night when the clocks go back is an hour longer.
 */
export function londonMinutes(date: string, start: string, end: string): number {
  const endDate = end <= start ? Temporal.PlainDate.from(date).add({ days: 1 }).toString() : date;
  return toMinute(endDate, end) - toMinute(date, start);
}
