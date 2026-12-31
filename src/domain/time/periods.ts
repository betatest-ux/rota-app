import { Temporal } from 'temporal-polyfill';

export type Period = { start: string; end: string };
export type PeriodRule =
  | { every: 'week' | 'fortnight' | 'four_weeks'; from: string }
  | { every: 'month'; startDay: number }
  | { every: 'year'; startMonth: number; startDay: number };

const day = (date: string) => Temporal.PlainDate.from(date);
const lengths = { week: 7, fortnight: 14, four_weeks: 28 };

export const addDays = (date: string, days: number) => day(date).add({ days }).toString();
export const daysBetween = (from: string, to: string) => day(from).until(day(to)).days;
/** 0 is Monday, 6 is Sunday. */
export const weekday = (date: string) => day(date).dayOfWeek - 1;
export const mondayOf = (date: string) => addDays(date, -weekday(date));

/** The remainder that is never negative, so cycles also work backwards. */
export const wrap = (value: number, length: number) => ((value % length) + length) % length;

/** The pay period, week, month or leave year that a date falls in. Both ends are included. */
export function periodContaining(rule: PeriodRule, date: string): Period {
  if (rule.every !== 'month' && rule.every !== 'year') {
    const length = lengths[rule.every];
    const start = addDays(date, -wrap(daysBetween(rule.from, date), length));
    return { start, end: addDays(start, length - 1) };
  }
  if (!Number.isInteger(rule.startDay) || rule.startDay < 1 || rule.startDay > 31) {
    throw new RangeError(`Not a day of the month: ${rule.startDay}`);
  }
  const months = rule.every === 'month' ? 1 : 12;
  const first = day(date).toPlainYearMonth();
  const anchor = rule.every === 'month' ? first : first.with({ month: rule.startMonth });
  // A start day of 31 means the last day of shorter months.
  const startIn = (offset: number) =>
    anchor
      .add({ months: offset * months })
      .toPlainDate({ day: rule.startDay })
      .toString();
  const offset = startIn(0) <= date ? 0 : -1;
  return { start: startIn(offset), end: addDays(startIn(offset + 1), -1) };
}
