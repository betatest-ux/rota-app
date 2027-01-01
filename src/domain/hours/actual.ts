import { type Duty, type SegmentInput, resolveDuty } from '../shifts/duty';
import { wallClock } from '../time/london';

const DAY = 24 * 60;
/** Nobody knows about the break until it has been entered, even as nought. */
export const breakEntered = (segments: SegmentInput[]) =>
  segments.some((s) => s.unpaidBreakMinutes !== undefined || s.paidBreakMinutes !== undefined);

const rests = (kind: SegmentInput['kind']) => kind === 'sleep_in' || kind === 'on_call_home';

/** What really happened, as people say it. Everything else about the shift went to plan. */
export type Happened = {
  lateMinutes?: number;
  missedBreak?: boolean;
  /** Awake and working in a sleep-in, or called out while on call. Replaces what was planned. */
  activeMinutes?: number;
};

/** The planned times with what happened put in. */
export function whatHappened(duty: Duty, happened: Happened): SegmentInput[] {
  const { lateMinutes = 0, missedBreak = false, activeMinutes } = happened;
  const segments = duty.segments.map((segment) => ({ ...segment }));
  if (missedBreak) {
    for (const segment of segments) {
      // Nought says there was no break. Leaving it out would say nobody knows.
      segment.unpaidBreakMinutes = 0;
      delete segment.paidBreakMinutes;
    }
  }
  if (activeMinutes !== undefined) {
    const asleep = segments.find(({ kind }) => rests(kind));
    if (asleep) asleep.activeMinutes = activeMinutes;
  }
  if (lateMinutes > 0) {
    const planned = resolveDuty(duty).segments.at(-1)!;
    const end = wallClock(planned.end + lateMinutes);
    const last = segments.at(-1)!;
    // Staying on after a sleep-in is work, not more sleep.
    if (rests(last.kind) || planned.minutes + lateMinutes >= DAY) {
      segments.push({ kind: 'work', start: last.end, end: end.time, startHour: last.endHour });
    } else {
      last.end = end.time;
      delete last.endHour;
    }
    // The hour that happens twice in October needs saying which one it is.
    const changed = segments.at(-1)!;
    const check = resolveDuty({ ...duty, segments }).end;
    if (check !== planned.end + lateMinutes) changed.endHour = 'later';
  }
  return segments;
}

const breakOf = (segments: SegmentInput[]) =>
  segments.reduce((sum, s) => sum + (s.unpaidBreakMinutes ?? 0) + (s.paidBreakMinutes ?? 0), 0);
const noBreak = (segments: SegmentInput[]) => breakEntered(segments) && breakOf(segments) === 0;
const activeOf = (segments: SegmentInput[]) =>
  segments.reduce((sum, s) => sum + (rests(s.kind) ? (s.activeMinutes ?? 0) : 0), 0);

export type Difference = {
  /** Less than nothing when it started later, or finished earlier, than planned. */
  earlyStartMinutes: number;
  lateMinutes: number;
  breakMinutes: number;
  /** There was no break at all, which was not the plan. */
  missedBreak: boolean;
  activeMinutes: number;
};

/** How what happened differs from the plan. Null if it went to plan. */
export function differenceFrom(planned: Duty, actual: SegmentInput[] | null): Difference | null {
  if (!actual) return null;
  const before = resolveDuty(planned);
  const after = resolveDuty({ ...planned, segments: actual });
  const difference = {
    earlyStartMinutes: before.start - after.start,
    lateMinutes: after.end - before.end,
    breakMinutes: breakOf(actual) - breakOf(planned.segments),
    missedBreak: noBreak(actual) && !noBreak(planned.segments),
    activeMinutes: activeOf(actual) - activeOf(planned.segments),
  };
  return Object.values(difference).some(Boolean) ? difference : null;
}

/** What to show in the quick entries, or null if the times were changed in a way they cannot say. */
export function readHappened(planned: Duty, actual: SegmentInput[] | null): Happened | null {
  if (!actual) return {};
  const found = differenceFrom(planned, actual);
  const happened: Happened = {
    lateMinutes: Math.max(0, found?.lateMinutes ?? 0),
    missedBreak: found?.missedBreak ?? false,
    activeMinutes: activeOf(actual),
  };
  const same = (a: SegmentInput[], b: SegmentInput[]) => {
    const plain = (list: SegmentInput[]) =>
      JSON.stringify(
        resolveDuty({ ...planned, segments: list }).segments.map((s) => [
          ...[s.kind, s.start, s.end, s.unpaidBreakMinutes ?? 0, s.paidBreakMinutes ?? 0],
          ...[s.activeMinutes ?? 0, s.paid !== false],
        ]),
      );
    return plain(a) === plain(b);
  };
  return same(whatHappened(planned, happened), actual) ? happened : null;
}
