import type { Nation } from '@/rules';

import { countHours } from '../hours/count';
import { resolveDuty, type Duty } from '../shifts/duty';
import { addDays, daysBetween } from '../time/periods';
import { limitsOn, minutesInWindow } from './rest';

/** Working time for each date that has a shift, in order. A night counts on the date it starts. */
export type WorkingByDate = [date: string, minutes: number][];
export function workingByDate(duties: Duty[]): WorkingByDate {
  const dates = new Map<string, number>();
  for (const duty of duties) {
    const { workingMinutes } = countHours(duty);
    if (workingMinutes > 0) dates.set(duty.date, (dates.get(duty.date) ?? 0) + workingMinutes);
  }
  return [...dates].sort(([a], [b]) => a.localeCompare(b));
}
const sum = (entries: WorkingByDate) => entries.reduce((total, [, minutes]) => total + minutes, 0);

export type AverageWeek = {
  periodStart: string;
  periodEnd: string;
  weeks: number;
  averageMinutes: number;
  over: boolean;
  excludedDays: number;
  /** False when leave needs replacing with later shifts that are not in the rota yet. */
  complete: boolean;
};

/**
 * The 48-hour average: (A + B) / C. A is hours in the period, B is hours from the next days worked,
 * one for each day of leave or sickness, and C is the number of weeks.
 * Pass the shifts from every job, including those after the period.
 */
export const averageWeek = ({ duties, ...options }: AverageOptions & { duties: Duty[] }) =>
  averageOf(workingByDate(duties), options);

export type AverageOptions = {
  nation: Nation;
  periodEnd: string;
  /** Residential and other care that needs staff all day and night averages over longer. */
  roundTheClockCare?: boolean;
  /** Weeks set by a collective or workforce agreement. */
  agreedWeeks?: number;
  /** For anyone employed for less than the whole period. */
  employmentStart?: string;
  /** Dates of annual leave, sickness and family leave in the period. */
  excludedDays?: ReadonlySet<string>;
};
/** The same, for working out many periods from one list. */
export function averageOf(worked: WorkingByDate, options: AverageOptions): AverageWeek {
  const { periodEnd, agreedWeeks, employmentStart, excludedDays = new Set<string>() } = options;
  const { adult } = limitsOn(options.nation, periodEnd);
  const usual = options.roundTheClockCare
    ? adult.averagingWeeksRoundTheClockCare
    : adult.averagingWeeks;
  const fullWeeks = agreedWeeks ?? usual;
  if (!Number.isInteger(fullWeeks) || fullWeeks < 1 || fullWeeks > adult.maxAgreedAveragingWeeks) {
    throw new RangeError(`Not a possible averaging period: ${fullWeeks} weeks`);
  }
  const fullStart = addDays(periodEnd, 1 - fullWeeks * 7);
  const joinedLater =
    employmentStart && employmentStart > fullStart && employmentStart <= periodEnd;
  const periodStart = joinedLater ? employmentStart : fullStart;
  const days = daysBetween(periodStart, periodEnd) + 1;

  const excluded = [...excludedDays].filter((d) => d >= periodStart && d <= periodEnd).length;
  const inPeriod = worked.filter(
    ([date]) => date >= periodStart && date <= periodEnd && !excludedDays.has(date),
  );
  const replacements = worked.filter(([date]) => date > periodEnd).slice(0, excluded);
  const total = sum(inPeriod) + sum(replacements);
  return {
    periodStart,
    periodEnd,
    weeks: days / 7,
    averageMinutes: Math.round((total * 7) / days),
    over: total * 7 > adult.weeklyMinutes * days,
    excludedDays: excluded,
    complete: replacements.length === excluded,
  };
}

export type NightWork = {
  /** At least 3 hours at night on most days worked. */
  nightWorker: boolean;
  averageMinutes: number;
  over: boolean;
  /** Round-the-clock care can go over the limit if it gives the same rest later. */
  exceptionMayApply: boolean;
  /** Only for work with special hazards or heavy strain: shifts over the limit. */
  longNights: { dutyId: string; minutes: number }[];
};

/** Night work average: hours ÷ (days in the period − weekly rest days). There is no opt-out. */
export function nightWork(options: {
  duties: Duty[];
  nation: Nation;
  periodStart: string;
  periodEnd: string;
  roundTheClockCare?: boolean;
  specialStrain?: boolean;
}): NightWork {
  const { nation, periodStart, periodEnd, roundTheClockCare = false } = options;
  const { adult } = limitsOn(nation, periodStart);
  const duties = options.duties.filter((d) => d.date >= periodStart && d.date <= periodEnd);
  const worked = workingByDate(duties);
  const nights = new Map<string, number>();
  for (const duty of duties) {
    for (const segment of resolveDuty(duty).segments) {
      if (segment.kind === 'on_call_home') continue;
      const minutes = minutesInWindow(segment, adult.nightStart, adult.nightEnd);
      nights.set(duty.date, (nights.get(duty.date) ?? 0) + minutes);
    }
  }
  const nightDates = [...nights.values()].filter((m) => m >= adult.nightWorkerMinutes).length;
  const nightWorker = nightDates * 2 > worked.length;
  const days = daysBetween(periodStart, periodEnd) + 1;
  const restDays = (days / 7) * (adult.weeklyRestMinutes / 1440);
  const total = sum(worked);
  const long = duties
    .map((duty) => ({ dutyId: duty.id, minutes: countHours(duty).workingMinutes }))
    .filter(({ minutes }) => minutes > adult.nightAverageMinutes);
  return {
    nightWorker,
    averageMinutes: Math.round(total / (days - restDays)),
    over: nightWorker && total > adult.nightAverageMinutes * (days - restDays),
    exceptionMayApply: roundTheClockCare,
    longNights: nightWorker && options.specialStrain ? long : [],
  };
}
