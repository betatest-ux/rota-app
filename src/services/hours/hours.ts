import type { Row, Store } from '@/db/store';
import { dateOf, dayNumber, weekStart } from '@/domain/calendar/grid';
import {
  type CountedShift,
  type Totals,
  contractedMinutes,
  totalHours,
} from '@/domain/hours/totals';
import {
  type Averages,
  type CheckSettings,
  type Finding,
  reviewAverages,
  reviewShifts,
  usualSettings,
} from '@/domain/rest/review';
import { type Duty, resolveDuty } from '@/domain/shifts/duty';
import { type Period, periodContaining } from '@/domain/time/periods';
import type { Nation } from '@/rules';
import { type Shift, isOn } from '@/services/calendar/days';

export type PeriodKind = 'week' | 'pay' | 'month' | 'year';

const plannedDuty = ({ id, jobId, date, segments }: Shift): Duty => ({
  ...{ id, jobId, date, segments },
});
export const actualDuty = (shift: Shift): Duty => ({
  ...plannedDuty(shift),
  segments: shift.actualSegments ?? shift.segments,
});

/** The period a date is in. Null for a pay period nobody has set up. */
export function periodOn(
  kind: PeriodKind,
  date: string,
  options: { weekStart: number; job: Row<'job'> | undefined },
): Period | null {
  if (kind === 'week') {
    const start = weekStart(dayNumber(date), options.weekStart);
    return { start: dateOf(start), end: dateOf(start + 6) };
  }
  if (kind === 'month') return periodContaining({ every: 'month', startDay: 1 }, date);
  if (kind === 'year') return periodContaining({ every: 'year', startMonth: 1, startDay: 1 }, date);
  const rule = options.job?.payOptions.period;
  return rule ? periodContaining(rule, date) : null;
}

export type PeriodHours = Totals & {
  /** Null when no job has contracted hours. */
  contractedMinutes: number | null;
};
/** Totals for one job, or for all of them. `now` is whole minutes since 1970. */
export function readHours(
  store: Store,
  { period, jobId, now }: { period: Period; jobId: string | null; now: number },
): PeriodHours {
  const jobs = store.jobs().filter(({ id }) => jobId === null || id === jobId);
  const options = new Map(jobs.map((job) => [job.id, job.payOptions]));
  const counted = store.shiftsBetween(period.start, period.end).flatMap((shift): CountedShift[] => {
    const jobOptions = options.get(shift.jobId);
    if (!jobOptions || shift.status === 'cancelled' || shift.status === 'swapped') return [];
    const planned = plannedDuty(shift);
    const duties = { planned, actual: actualDuty(shift), options: jobOptions };
    if (shift.status === 'leave' || shift.status === 'sick')
      return [{ ...duties, actual: planned, state: shift.status }];
    const done = shift.status === 'worked' || resolveDuty(duties.actual).end <= now;
    return [{ ...duties, state: done ? 'done' : 'to_come' }];
  });
  const contracts = jobs
    .map(({ contractedWeeklyMinutes: weeklyMinutes, startDate, endDate }) =>
      contractedMinutes({ weeklyMinutes, startDate, endDate }, period),
    )
    .filter((minutes) => minutes !== null);
  return {
    ...totalHours(counted),
    contractedMinutes: contracts.length === 0 ? null : contracts.reduce((a, b) => a + b, 0),
  };
}

export const readCheckSettings = (store: Store): CheckSettings => ({
  ...usualSettings,
  ...store.setting<Partial<CheckSettings>>('checks', {}),
});
/** The limits are the same everywhere. This decides whose guidance to show. */
export const checkNation = (store: Store): Nation => store.jobs()[0]?.nation ?? 'england';

const around = (period: Period, before: number, after: number) =>
  [dateOf(dayNumber(period.start) - before), dateOf(dayNumber(period.end) + after)] as const;

/** Checks on single shifts, days and weeks. Every job counts, because the law adds them together. */
export function checkShifts(store: Store, period: Period, draft?: Shift): Finding[] {
  const shifts = store
    .shiftsBetween(...around(period, 15, 15))
    .filter(({ id }) => id !== draft?.id);
  return reviewShifts({
    duties: [...shifts, ...(draft ? [draft] : [])]
      .filter(({ status }) => isOn(status))
      .map(actualDuty),
    nation: checkNation(store),
    settings: readCheckSettings(store),
    ...{ from: period.start, to: period.end },
  });
}

const WEEKS_AHEAD = 26;
/** The 48-hour average up to the end of a week, and whether one of the weeks after goes over. */
export function checkAverages(store: Store, periodEnd: string): Averages | null {
  const settings = readCheckSettings(store);
  const weeks = Math.max(26, settings.agreedWeeks ?? 0);
  const shifts = store.shiftsBetween(
    dateOf(dayNumber(periodEnd) - weeks * 7),
    // Days of leave are replaced by later days worked, so it can need some after the last week.
    dateOf(dayNumber(periodEnd) + (WEEKS_AHEAD + 8) * 7),
  );
  const working = new Set(shifts.filter(({ status }) => isOn(status)).map(({ date }) => date));
  const first = dateOf(dayNumber(periodEnd) - weeks * 7);
  // Unpaid and other time off is not in the law's list of days to leave out.
  const counted = new Map(
    store
      .timeOff(first, periodEnd)
      .filter(({ kind }) => kind === 'annual' || kind === 'sick' || kind === 'family')
      .map((booking) => [booking.id, booking]),
  );
  const off = [
    ...shifts
      .filter(({ status }) => status === 'leave' || status === 'sick')
      .filter(({ leaveBookingId: id }) => id === null || counted.has(id))
      .map(({ date }) => date),
    // The whole of the leave, with its rest days.
    ...[...counted.values()].flatMap(({ startDate, endDate }) => {
      const from = Math.max(dayNumber(startDate), dayNumber(first));
      const days = dayNumber(endDate) - from + 1;
      return Array.from({ length: days }, (_, i) => dateOf(from + i));
    }),
  ].filter((date) => !working.has(date));
  const starts = store.jobs().map(({ startDate }) => startDate);
  const known = starts.filter((date) => date !== null);
  return reviewAverages({
    duties: shifts.filter(({ status }) => isOn(status)).map(actualDuty),
    nation: checkNation(store),
    ...{ settings, periodEnd, ahead: WEEKS_AHEAD, excludedDays: new Set(off) },
    history: {
      started: known.length === starts.length ? (known.sort()[0] ?? null) : null,
      firstShift: store.firstShift(),
    },
  });
}
