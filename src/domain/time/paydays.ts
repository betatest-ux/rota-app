import { Temporal } from 'temporal-polyfill';

import { addDays, daysBetween, type Period } from './periods';

/** One payday the user knows, and the first day of the pay period it was for. */
export type Payday = { date: string; periodStart: string };

const day = (date: string) => Temporal.PlainDate.from(date);
const months = (from: Temporal.PlainDate, to: Temporal.PlainDate) =>
  (to.year - from.year) * 12 + to.month - from.month;

/**
 * The payday for another period, in the same rhythm. For monthly pay it is the same day of the
 * month, and the last day stays the last day. Employers move one that falls on a day off, and the
 * app cannot know how, so it is not moved here.
 */
export function paydayFor(payday: Payday, period: Period, monthly: boolean): string {
  if (!monthly) return addDays(period.start, daysBetween(payday.periodStart, payday.date));
  const known = day(payday.date);
  const after = months(day(payday.periodStart), known);
  const month = day(period.start).toPlainYearMonth().add({ months: after });
  const last = known.day === known.daysInMonth;
  return month.toPlainDate({ day: last ? 31 : known.day }).toString();
}
