import { resolveDuty, type Duty, type Segment, type SegmentKind } from '../shifts/duty';
import { toMinute, wallClock } from '../time/london';
import { addDays } from '../time/periods';
import { share } from './share';

/** Whether an hourly rate is paid for all of the time, only time spent working, or none. */
export type HourlyPay = 'all' | 'active' | 'none';
export type CountOptions = {
  hourly?: Partial<Record<SegmentKind, HourlyPay>>;
  /** Without somewhere suitable to sleep, the minimum wage covers the whole sleep-in. */
  suitableSleepingFacilities?: boolean;
};
/** Three different answers to "how many hours?". They must never be merged. */
export type HourCounts = {
  workingMinutes: number;
  minimumWageMinutes: number;
  paidMinutes: number;
};

export function countSegment(segment: Segment, options: CountOptions = {}): HourCounts {
  const {
    kind,
    minutes,
    unpaidBreakMinutes = 0,
    paidBreakMinutes = 0,
    activeMinutes = 0,
  } = segment;
  const unpaidRemoved = minutes - unpaidBreakMinutes;
  const worked = unpaidRemoved - paidBreakMinutes;
  const asleep = kind === 'sleep_in' && options.suitableSleepingFacilities !== false;
  const waiting = kind === 'on_call_home';
  const usual: HourlyPay = kind === 'sleep_in' || waiting ? 'active' : 'all';
  const hourly = segment.paid === false ? 'none' : (options.hourly?.[kind] ?? usual);
  return {
    workingMinutes: waiting ? activeMinutes : worked,
    minimumWageMinutes: asleep || waiting ? activeMinutes : worked,
    paidMinutes: { all: unpaidRemoved, active: activeMinutes, none: 0 }[hourly],
  };
}

export function countHours(duty: Duty, options?: CountOptions): HourCounts {
  const total: HourCounts = { workingMinutes: 0, minimumWageMinutes: 0, paidMinutes: 0 };
  for (const segment of resolveDuty(duty).segments) {
    const counts = countSegment(segment, options);
    total.workingMinutes += counts.workingMinutes;
    total.minimumWageMinutes += counts.minimumWageMinutes;
    total.paidMinutes += counts.paidMinutes;
  }
  return total;
}

/** More than half a sleep-in spent working: it may count as a waking night for the minimum wage. */
export const sleepInMostlyAwake = (duty: Duty) =>
  resolveDuty(duty).segments.some(
    ({ kind, activeMinutes = 0, minutes }) => kind === 'sleep_in' && activeMinutes * 2 > minutes,
  );

/** Working time for each calendar day. A shift past midnight is split between the two days. */
export function workingMinutesByDay(duties: Duty[]): Map<string, number> {
  const days = new Map<string, number>();
  for (const segment of duties.flatMap((duty) => resolveDuty(duty).segments)) {
    const { workingMinutes } = countSegment(segment);
    if (workingMinutes === 0) continue;
    const parts: { date: string; minutes: number }[] = [];
    for (let at = segment.start; at < segment.end;) {
      const { date } = wallClock(at);
      const until = Math.min(segment.end, toMinute(addDays(date, 1), '00:00'));
      parts.push({ date, minutes: until - at });
      at = until;
    }
    const shares = share(
      workingMinutes,
      parts.map((part) => part.minutes),
    );
    parts.forEach(({ date }, i) => days.set(date, (days.get(date) ?? 0) + shares[i]!));
  }
  return new Map([...days].sort(([a], [b]) => a.localeCompare(b)));
}
