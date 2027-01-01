import type { Duty } from '../shifts/duty';
import { addDays, daysBetween, type Period } from '../time/periods';
import { type CountOptions, countHours, type HourCounts } from './count';

/** A shift, with what was planned and what is now known. */
export type CountedShift = {
  planned: Duty;
  /** The same as planned unless the user said something different happened. */
  actual: Duty;
  state: 'done' | 'to_come' | 'leave' | 'sick';
  options?: CountOptions;
};
export type Totals = {
  /** Worked so far. */
  done: HourCounts;
  toCome: HourCounts;
  leave: HourCounts;
  sick: HourCounts;
  /** Shifts that went differently, and how much paid time that added or took away. */
  changed: { shifts: number; paidMinutes: number };
  shifts: number;
  sleepIns: number;
};

const none = (): HourCounts => ({ workingMinutes: 0, minimumWageMinutes: 0, paidMinutes: 0 });
const add = (total: HourCounts, more: HourCounts) => {
  total.workingMinutes += more.workingMinutes;
  total.minimumWageMinutes += more.minimumWageMinutes;
  total.paidMinutes += more.paidMinutes;
};
export const sumOf = (...counts: HourCounts[]): HourCounts => {
  const total = none();
  counts.forEach((each) => add(total, each));
  return total;
};

export function totalHours(shifts: CountedShift[]): Totals {
  const totals: Totals = {
    ...{ done: none(), toCome: none(), leave: none(), sick: none() },
    ...{ changed: { shifts: 0, paidMinutes: 0 }, shifts: 0, sleepIns: 0 },
  };
  for (const { planned, actual, state, options } of shifts) {
    const counts = countHours(actual, options);
    add(totals[state === 'to_come' ? 'toCome' : state], counts);
    if (state === 'leave' || state === 'sick') continue;
    totals.shifts++;
    totals.sleepIns += actual.segments.filter(({ kind }) => kind === 'sleep_in').length;
    if (actual.segments !== planned.segments) {
      totals.changed.shifts++;
      totals.changed.paidMinutes += counts.paidMinutes - countHours(planned, options).paidMinutes;
    }
  }
  return totals;
}

/** Contracted hours for some days, leaving out days before a job started or after it finished. */
export function contractedMinutes(
  job: { weeklyMinutes: number | null; startDate: string | null; endDate: string | null },
  period: Period,
): number | null {
  if (job.weeklyMinutes === null) return null;
  const start = job.startDate && job.startDate > period.start ? job.startDate : period.start;
  const end = job.endDate && job.endDate < period.end ? job.endDate : period.end;
  const days = Math.max(0, daysBetween(start, addDays(end, 1)));
  return Math.round((job.weeklyMinutes * days) / 7);
}
