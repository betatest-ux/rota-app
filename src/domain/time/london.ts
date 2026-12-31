import { Temporal } from 'temporal-polyfill';

export const TIME_ZONE = 'Europe/London';

/**
 * Real minutes between two London clock times. An end at or before the start is the next day.
 * Clock changes are counted, so a night when the clocks go back is an hour longer.
 */
export function londonMinutes(date: string, start: string, end: string): number {
  const day = Temporal.PlainDate.from(date);
  const startTime = Temporal.PlainTime.from(start);
  const endTime = Temporal.PlainTime.from(end);
  const endDay = Temporal.PlainTime.compare(endTime, startTime) <= 0 ? day.add({ days: 1 }) : day;
  return day
    .toZonedDateTime({ timeZone: TIME_ZONE, plainTime: startTime })
    .until(endDay.toZonedDateTime({ timeZone: TIME_ZONE, plainTime: endTime }))
    .total('minutes');
}
