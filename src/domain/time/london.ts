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

/**
 * A London clock time as whole minutes since 1970, so real time can be added and compared.
 * A time in the hour skipped in March moves on an hour, as phones do.
 */
export function toMinute(date: string, time: string, hour: RepeatedHour = 'earlier'): number {
  const local = plain(date, time);
  const zoned = local.toZonedDateTime(TIME_ZONE, { disambiguation: 'compatible' });
  if (hour === 'earlier') return zoned.epochMilliseconds / MS;
  const later = local.toZonedDateTime(TIME_ZONE, { disambiguation: 'later' });
  return later.epochMilliseconds / MS;
}

export function wallClock(minute: number): { date: string; time: string } {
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
