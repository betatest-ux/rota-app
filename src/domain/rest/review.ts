import { type Nation, workingTimeOn } from '@/rules';

import { breakEntered } from '../hours/actual';
import { sleepInMostlyAwake, workingMinutesByDay } from '../hours/count';
import type { Duty } from '../shifts/duty';
import { addDays, daysBetween, mondayOf, wrap } from '../time/periods';
import { type AverageWeek, averageOf, nightWork, type NightWork, workingByDate } from './averages';
import { breaks, dailyRest, limitsOn, longDays, weeklyRest, youngWorkerChecks } from './rest';

export const checkIds = [
  'daily_rest',
  'long_day',
  'weekly_rest',
  'break',
  'break_not_entered',
  'average_week',
  'night_average',
  'long_night',
  'sleep_in_awake',
  'weekly_limit',
  'young_day',
  'young_week',
  'young_night',
] as const;
export type CheckId = (typeof checkIds)[number];

/** What the app has to be told about somebody before it can check their hours. */
export type CheckSettings = {
  under18: boolean;
  /** Residential and other care that has staff all day and night. */
  roundTheClockCare: boolean;
  /** Weeks to average over, if a union or workforce agreement says. */
  agreedWeeks: number | null;
  optedOut: boolean;
  /** A risk assessment says the night work has special hazards or heavy strain. */
  specialStrain: boolean;
  restBasis: 'week' | 'fortnight';
  /** A limit of the user's own, in their own words. */
  weeklyLimit: { label: string; minutes: number } | null;
  off: CheckId[];
};
export const usualSettings: CheckSettings = {
  ...{ under18: false, roundTheClockCare: true, agreedWeeks: null, optedOut: false },
  ...{ specialStrain: false, restBasis: 'week', weeklyLimit: null, off: [] },
};

/** Something worth checking, with the numbers behind it. */
export type Finding = {
  check: CheckId;
  /** The day it is about. For a week or an average, its last day. */
  date: string;
  dutyIds: string[];
  /** What was found, and what it was compared with. */
  minutes: number;
  limitMinutes: number;
  /** Daily rest only: on call at home during the gap. */
  onCallAtHome?: boolean;
  /** Weekly rest only: there was a day off, but without the daily rest as well. */
  onlyWithoutDailyRest?: boolean;
};
export const findingKey = ({ check, date, dutyIds }: Finding) => [check, date, ...dutyIds].join();

const inRange = (from: string, to: string) => (date: string) => date >= from && date <= to;
/** A fixed Monday, so that fortnights do not move with the dates being looked at. */
const aMonday = '2024-01-01';
function restStart(from: string, basis: CheckSettings['restBasis']): string {
  const monday = mondayOf(from);
  return basis === 'week' ? monday : addDays(monday, -wrap(daysBetween(aMonday, monday), 14));
}

/**
 * Every check that looks at single shifts, days and weeks, for the days from `from` to `to`.
 * Pass worked and planned shifts from every job, with a fortnight extra at each end.
 */
export function reviewShifts(options: {
  duties: Duty[];
  nation: Nation;
  settings: CheckSettings;
  from: string;
  to: string;
}): Finding[] {
  const { nation, settings, from, to } = options;
  // There are no rules in the app for older shifts.
  const duties = options.duties.filter((duty) => workingTimeOn(nation, duty.date).known);
  const young = settings.under18;
  const worker = { nation, young };
  const wanted = inRange(from, to);
  const dateOf = new Map(duties.map(({ id, date }) => [id, date]));
  const inside = duties.filter(({ date }) => wanted(date));
  const limits = (date: string) => limitsOn(nation, date)[young ? 'young' : 'adult'];

  const found: Finding[] = [];
  for (const rest of dailyRest(duties, worker)) {
    found.push({
      ...{ check: 'daily_rest', date: dateOf.get(rest.before)! },
      ...{ dutyIds: [rest.after, rest.before], minutes: rest.restMinutes },
      ...{ limitMinutes: rest.neededMinutes, onCallAtHome: rest.onCallAtHome },
    });
  }
  for (const { dutyIds, dayMinutes } of longDays(duties, worker)) {
    const date = dateOf.get(dutyIds[0]!)!;
    const limitMinutes = 24 * 60 - limits(date).dailyRestMinutes;
    found.push({ check: 'long_day', date, dutyIds, minutes: dayMinutes, limitMinutes });
  }
  const basis = young ? 'week' : settings.restBasis;
  // A week belongs to the days it ends in, so it is never counted in two months.
  for (const week of weeklyRest(duties, {
    ...{ ...worker, basis, from: restStart(from, basis), to },
  })) {
    if (week.met && week.metWithDailyRest) continue;
    const { adult, young: under18 } = limitsOn(nation, week.start);
    const adultRest =
      basis === 'fortnight' ? adult.fortnightlyRestMinutes : adult.weeklyRestMinutes;
    found.push({
      ...{ check: 'weekly_rest', date: week.end, dutyIds: [], minutes: week.longestRestMinutes },
      limitMinutes: young ? under18.weeklyRestMinutes : adultRest,
      onlyWithoutDailyRest: week.met,
    });
  }
  for (const missing of breaks(inside, worker)) {
    const duty = inside.find(({ id }) => id === missing.dutyId)!;
    found.push({
      // A gap between two parts of a shift is a break somebody has entered.
      check:
        breakEntered(duty.segments) || missing.breakMinutes > 0 ? 'break' : 'break_not_entered',
      ...{ date: duty.date, dutyIds: [duty.id] },
      ...{ minutes: missing.breakMinutes, limitMinutes: missing.neededMinutes },
    });
  }
  for (const duty of inside.filter(sleepInMostlyAwake)) {
    const sleepIn = duty.segments.find((s) => s.kind === 'sleep_in' && s.activeMinutes)!;
    found.push({
      ...{ check: 'sleep_in_awake', date: duty.date, dutyIds: [duty.id] },
      ...{ minutes: sleepIn.activeMinutes!, limitMinutes: 0 },
    });
  }

  if (young) {
    for (const { type, date, minutes } of youngWorkerChecks(duties, nation)) {
      const rule = limitsOn(nation, date).young;
      found.push({
        check: ({ day: 'young_day', week: 'young_week', night: 'young_night' } as const)[type],
        date: type === 'week' ? addDays(date, 6) : date,
        ...{ dutyIds: [], minutes },
        limitMinutes: { day: rule.dailyMinutes, week: rule.weeklyMinutes, night: 0 }[type],
      });
    }
  }
  if (settings.weeklyLimit) {
    const weeks = new Map<string, number>();
    for (const [date, minutes] of workingMinutesByDay(duties)) {
      const end = addDays(mondayOf(date), 6);
      weeks.set(end, (weeks.get(end) ?? 0) + minutes);
    }
    const limitMinutes = settings.weeklyLimit.minutes;
    for (const [date, minutes] of weeks) {
      if (minutes > limitMinutes)
        found.push({ check: 'weekly_limit', date, dutyIds: [], minutes, limitMinutes });
    }
  }
  return found
    .filter(({ check, date }) => wanted(date) && !settings.off.includes(check))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** Somebody's own history decides how far back an average can go. */
export type History = {
  /** When they started, if every job says. */
  started: string | null;
  /** The first shift in the app. */
  firstShift: string | null;
};
/** With less than this, a few shifts close together would look like far too many hours a week. */
const ENOUGH_WEEKS = 4;
export type Averages = {
  week: AverageWeek;
  night: NightWork | null;
  limitMinutes: number;
  nightLimitMinutes: number;
  /** False when the app only has part of the time the average should cover. */
  covered: boolean;
  /** False when that part is so short that the average would mean little. */
  enough: boolean;
  findings: Finding[];
};

/**
 * The 48-hour and night averages for the weeks up to `periodEnd`, and the first week after it that
 * would go over. Null when the app has no rules for that date, or the person is under 18: their
 * hours are never averaged.
 */
export function reviewAverages(options: {
  duties: Duty[];
  nation: Nation;
  settings: CheckSettings;
  periodEnd: string;
  /** How many more weeks to look at. */
  ahead: number;
  excludedDays: ReadonlySet<string>;
  history: History;
}): Averages | null {
  const { duties, nation, settings, periodEnd, excludedDays, history } = options;
  const rule = workingTimeOn(nation, periodEnd);
  if (settings.under18 || !rule.known) return null;
  const { adult } = rule.rule;
  const worked = workingByDate(duties);
  const known = history.started ?? history.firstShift ?? periodEnd;
  const agreedWeeks = settings.agreedWeeks ?? undefined;
  const { roundTheClockCare } = settings;

  const weekEnding = (end: string) => {
    const week = averageOf(worked, {
      ...{ nation, periodEnd: end, roundTheClockCare, agreedWeeks },
      ...{ excludedDays, employmentStart: known },
    });
    return { week, covered: history.started !== null || week.periodStart > known };
  };
  const nightEnding = (end: string) => {
    const weeks = agreedWeeks ?? adult.averagingWeeks;
    const full = addDays(end, 1 - weeks * 7);
    const periodStart = known > full && known <= end ? known : full;
    const night = workingTimeOn(nation, periodStart).known
      ? nightWork({
          ...{ duties, nation, periodStart, periodEnd: end, roundTheClockCare },
          specialStrain: settings.specialStrain,
        })
      : null;
    return { night, covered: history.started !== null || periodStart > known };
  };

  const now = { ...weekEnding(periodEnd), ...nightEnding(periodEnd) };
  const covered = weekEnding(periodEnd).covered;
  const findings: Finding[] = [];
  const wants = (check: CheckId) => !settings.off.includes(check);
  const ends = Array.from({ length: options.ahead + 1 }, (_, i) => addDays(periodEnd, i * 7));
  if (wants('average_week') && !settings.optedOut) {
    const end = ends.find((each) => {
      const { week, covered } = weekEnding(each);
      return week.over && covered;
    });
    if (end) {
      const { averageMinutes: minutes } = weekEnding(end).week;
      findings.push({
        ...{ check: 'average_week', date: end, dutyIds: [], minutes },
        limitMinutes: adult.weeklyMinutes,
      });
    }
  }
  const { night } = now;
  if (night?.over && now.covered && wants('night_average')) {
    findings.push({
      ...{ check: 'night_average', date: periodEnd, dutyIds: [], minutes: night.averageMinutes },
      limitMinutes: adult.nightAverageMinutes,
    });
  }
  if (night && wants('long_night')) {
    const dates = new Map(duties.map(({ id, date }) => [id, date]));
    for (const { dutyId, minutes } of night.longNights) {
      findings.push({
        ...{ check: 'long_night', date: dates.get(dutyId)!, dutyIds: [dutyId], minutes },
        limitMinutes: adult.nightAverageMinutes,
      });
    }
  }
  return {
    ...{ week: now.week, night, covered, findings },
    enough: covered || now.week.weeks >= ENOUGH_WEEKS,
    ...{ limitMinutes: adult.weeklyMinutes, nightLimitMinutes: adult.nightAverageMinutes },
  };
}
