import { workingTimeOn, type AdultLimits, type Nation, type YoungLimits } from '@/rules';

import { countSegment, workingMinutesByDay } from '../hours/count';
import { resolveDuty, type Duty, type ResolvedDuty, type Segment } from '../shifts/duty';
import { toMinute, wallClock } from '../time/london';
import { addDays, mondayOf } from '../time/periods';

export type Worker = { nation: Nation; young: boolean };

/** Throws for dates the app has no rules for, so a wrong limit can never be used. */
export function limitsOn(nation: Nation, date: string): { adult: AdultLimits; young: YoungLimits } {
  const found = workingTimeOn(nation, date);
  if (!found.known) throw new RangeError(`No working time rules for ${date}`);
  return found.rule;
}

const isWork = (segment: Segment) => segment.kind !== 'on_call_home';
const resolved = (duties: Duty[]) => duties.map(resolveDuty).sort((a, b) => a.start - b.start);

type WorkingDay = { date: string; dutyIds: string[]; start: number; end: number };

/** Shifts on the same date are one working day, so a split shift is not a missed rest. */
function workingDays(duties: ResolvedDuty[]): WorkingDay[] {
  const days: WorkingDay[] = [];
  for (const duty of duties) {
    const work = duty.segments.filter(isWork);
    if (work.length === 0) continue;
    const start = work[0]!.start;
    const end = work.at(-1)!.end;
    const previous = days.at(-1);
    if (previous && previous.date === duty.date) {
      previous.dutyIds.push(duty.id);
      previous.end = Math.max(previous.end, end);
    } else {
      days.push({ date: duty.date, dutyIds: [duty.id], start, end });
    }
  }
  return days;
}

export type ShortRest = {
  after: string;
  before: string;
  restMinutes: number;
  neededMinutes: number;
  shortMinutes: number;
  /** On call at home is not working time, but being called out breaks the rest. */
  onCallAtHome: boolean;
};

/** Gaps between working days that are shorter than the daily rest. */
export function dailyRest(duties: Duty[], worker: Worker): ShortRest[] {
  const sorted = resolved(duties);
  const days = workingDays(sorted);
  const onCall = sorted.flatMap((duty) => duty.segments.filter((segment) => !isWork(segment)));
  return days.slice(1).flatMap((next, i) => {
    const last = days[i]!;
    const limits = limitsOn(worker.nation, last.date);
    const neededMinutes = limits[worker.young ? 'young' : 'adult'].dailyRestMinutes;
    const restMinutes = Math.max(0, next.start - last.end);
    if (restMinutes >= neededMinutes) return [];
    return [
      {
        after: last.dutyIds.at(-1)!,
        before: next.dutyIds[0]!,
        restMinutes,
        neededMinutes,
        shortMinutes: neededMinutes - restMinutes,
        onCallAtHome: onCall.some((s) => s.start < next.start && s.end > last.end),
      },
    ];
  });
}

export type LongDay = { dutyIds: string[]; dayMinutes: number; shortMinutes: number };

/**
 * Working days too long to leave the daily rest within 24 hours. This finds the long duty itself,
 * such as a late, sleep-in and early. `dailyRest` finds the short gap after one.
 */
export function longDays(duties: Duty[], worker: Worker): LongDay[] {
  return workingDays(resolved(duties)).flatMap(({ date, dutyIds, start, end }) => {
    const limits = limitsOn(worker.nation, date);
    const needed = limits[worker.young ? 'young' : 'adult'].dailyRestMinutes;
    const dayMinutes = end - start;
    const shortMinutes = Math.min(needed, dayMinutes - (1440 - needed));
    return shortMinutes > 0 ? [{ dutyIds, dayMinutes, shortMinutes }] : [];
  });
}

export type RestPeriod = {
  start: string;
  end: string;
  longestRestMinutes: number;
  met: boolean;
  /** The weekly rest should normally be on top of the daily rest. */
  metWithDailyRest: boolean;
  shortMinutes: number;
};

/** Weekly rest for each week, Monday to Sunday, or for each fortnight, from `from` to `to`. */
export function weeklyRest(
  duties: Duty[],
  options: Worker & { basis: 'week' | 'fortnight'; from: string; to: string },
): RestPeriod[] {
  const spans = resolved(duties).flatMap((duty) => duty.segments.filter(isWork));
  spans.sort((a, b) => a.start - b.start);
  // Under 18s need their rest every week, so a fortnight cannot be used.
  const fortnight = options.basis === 'fortnight' && !options.young;
  const days = fortnight ? 14 : 7;
  const periods: RestPeriod[] = [];
  for (let start = mondayOf(options.from); start <= options.to; start = addDays(start, days)) {
    const from = toMinute(start, '00:00');
    const to = toMinute(addDays(start, days), '00:00');
    const inside = spans.filter((span) => span.start < to && span.end > from);
    if (inside.length === 0) continue;
    const { adult, young } = limitsOn(options.nation, start);
    const rests: number[] = [];
    let free = from;
    for (const span of inside) {
      rests.push(Math.max(0, span.start - free));
      free = Math.max(free, span.end);
    }
    rests.push(Math.max(0, to - free));
    rests.sort((a, b) => b - a);
    const longest = rests[0]!;
    const second = rests[1]!;
    const one = adult.weeklyRestMinutes;
    const withDaily = one + adult.dailyRestMinutes;
    const needed = options.young
      ? young.weeklyRestMinutes
      : fortnight
        ? adult.fortnightlyRestMinutes
        : one;
    const counted = fortnight
      ? Math.max(longest, Math.min(longest, one) + Math.min(second, one))
      : longest;
    const met = counted >= needed;
    periods.push({
      start,
      end: addDays(start, days - 1),
      longestRestMinutes: longest,
      met,
      metWithDailyRest: options.young
        ? met
        : longest >= needed + adult.dailyRestMinutes || (fortnight && second >= withDaily),
      shortMinutes: Math.max(0, needed - counted),
    });
  }
  return periods;
}

export type MissingBreak = {
  dutyId: string;
  workedMinutes: number;
  breakMinutes: number;
  neededMinutes: number;
};

/**
 * Shifts long enough to need a break, without one. Time asleep in a sleep-in is not counted as
 * work here, and a gap between parts of a duty counts as a break.
 */
export function breaks(duties: Duty[], worker: Worker): MissingBreak[] {
  return resolved(duties).flatMap((duty) => {
    const limits = limitsOn(worker.nation, duty.date)[worker.young ? 'young' : 'adult'];
    let workedMinutes = 0;
    let longestBreak = 0;
    duty.segments.forEach((segment, i) => {
      const { unpaidBreakMinutes = 0, paidBreakMinutes = 0, activeMinutes = 0 } = segment;
      workedMinutes +=
        segment.kind === 'sleep_in' ? activeMinutes : countSegment(segment).workingMinutes;
      const previous = duty.segments[i - 1];
      const gap = previous ? segment.start - previous.end : 0;
      longestBreak = Math.max(longestBreak, unpaidBreakMinutes + paidBreakMinutes, gap);
    });
    if (workedMinutes <= limits.breakAfterMinutes || longestBreak >= limits.breakMinutes) return [];
    return [
      {
        dutyId: duty.id,
        workedMinutes,
        breakMinutes: longestBreak,
        neededMinutes: limits.breakMinutes,
      },
    ];
  });
}

/** Minutes of a part that fall between two clock times, such as 23:00 and 06:00. */
export function minutesInWindow(segment: Segment, from: string, to: string): number {
  let total = 0;
  const lastDay = wallClock(segment.end).date;
  for (
    let date = addDays(wallClock(segment.start).date, -1);
    date <= lastDay;
    date = addDays(date, 1)
  ) {
    const start = toMinute(date, from);
    const end = toMinute(addDays(date, 1), to);
    total += Math.max(0, Math.min(segment.end, end) - Math.max(segment.start, start));
  }
  return total;
}

export type YoungCheck = { type: 'day' | 'week' | 'night'; date: string; minutes: number };

/** Limits for workers under 18: hours in a day, hours in a week with no averaging, and nights. */
export function youngWorkerChecks(duties: Duty[], nation: Nation): YoungCheck[] {
  const found: YoungCheck[] = [];
  const weeks = new Map<string, number>();
  for (const [date, minutes] of workingMinutesByDay(duties)) {
    if (minutes > limitsOn(nation, date).young.dailyMinutes)
      found.push({ type: 'day', date, minutes });
    weeks.set(mondayOf(date), (weeks.get(mondayOf(date)) ?? 0) + minutes);
  }
  for (const [date, minutes] of weeks) {
    if (minutes > limitsOn(nation, date).young.weeklyMinutes)
      found.push({ type: 'week', date, minutes });
  }
  for (const duty of resolved(duties)) {
    const { nightStart, nightEnd } = limitsOn(nation, duty.date).young;
    const minutes = duty.segments
      .filter(isWork)
      .reduce((sum, segment) => sum + minutesInWindow(segment, nightStart, nightEnd), 0);
    if (minutes > 0) found.push({ type: 'night', date: duty.date, minutes });
  }
  return found;
}
