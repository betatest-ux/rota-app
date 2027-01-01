import { clockChange, toMinute, wallClock, type RepeatedHour } from '../time/london';
import { addDays } from '../time/periods';
import { dayNumber } from '../calendar/grid';

export type SegmentKind =
  | 'work'
  | 'waking_night'
  | 'sleep_in'
  | 'on_call_home'
  | 'on_call_site'
  | 'training'
  | 'supervision'
  | 'travel_between_sites';

/** One part of a duty, in London clock times. */
export type SegmentInput = {
  kind: SegmentKind;
  start: string;
  end: string;
  /** Only needed when a time falls in the hour that happens twice in October. */
  startHour?: RepeatedHour;
  endHour?: RepeatedHour;
  unpaidBreakMinutes?: number;
  paidBreakMinutes?: number;
  /** Awake and working in a sleep-in, or called out while on call at home. */
  activeMinutes?: number;
  /** False for work the employer does not pay for, such as unpaid training. */
  paid?: boolean;
};

export type Duty = { id: string; jobId: string; date: string; segments: SegmentInput[] };

/** `start` and `end` are whole minutes since 1970. `minutes` is real time, clock changes included. */
export type Segment = Omit<SegmentInput, 'start' | 'end'> & {
  start: number;
  end: number;
  minutes: number;
  /** The length the clock faces show. It differs from `minutes` only when the clocks change. */
  clockMinutes: number;
};
export type ResolvedDuty = Omit<Duty, 'segments'> & {
  start: number;
  end: number;
  segments: Segment[];
};

const clockMinutesBetween = (start: string, end: string) => {
  const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
  const length = minutes(end) - minutes(start);
  return length > 0 ? length : length + 1440;
};

function startAfter(previousEnd: number, segment: SegmentInput): number {
  const previous = wallClock(previousEnd);
  if (previous.time === segment.start) return previousEnd;
  const candidates = [
    toMinute(previous.date, segment.start, segment.startHour),
    toMinute(previous.date, segment.start, 'later'),
    toMinute(addDays(previous.date, 1), segment.start, segment.startHour),
  ];
  return candidates.find((minute) => minute >= previousEnd)!;
}

function endAfter(start: number, date: string, segment: SegmentInput): number {
  const chosen = toMinute(date, segment.end, segment.endHour);
  if (chosen > start && (segment.end > segment.start || segment.endHour === 'later')) return chosen;
  if (segment.end <= segment.start) {
    return toMinute(addDays(date, 1), segment.end, segment.endHour);
  }
  const later = toMinute(date, segment.end, 'later');
  if (segment.endHour === undefined && later > start) return later;
  throw new RangeError('This shift ends before it starts, because of the clock change');
}

const whole = (value: number, max: number) => Number.isInteger(value) && value >= 0 && value <= max;

/**
 * Turns clock times into real times. Each part starts at the next time its clock says, after the
 * part before it, so a duty can run past midnight and can have gaps.
 * Throws a RangeError for times or breaks that cannot be right.
 */
export function resolveDuty(duty: Duty): ResolvedDuty {
  const segments: Segment[] = [];
  for (const input of duty.segments) {
    const previous = segments.at(-1);
    const start = previous
      ? startAfter(previous.end, input)
      : toMinute(duty.date, input.start, input.startHour);
    const date = previous ? wallClock(start).date : duty.date;
    const end = endAfter(start, date, input);
    const minutes = end - start;
    const { unpaidBreakMinutes = 0, paidBreakMinutes = 0, activeMinutes = 0 } = input;
    if (
      !whole(unpaidBreakMinutes, minutes) ||
      !whole(paidBreakMinutes, minutes - unpaidBreakMinutes) ||
      !whole(activeMinutes, minutes)
    ) {
      throw new RangeError('Breaks and time awake must be whole minutes that fit in the shift');
    }
    const clockMinutes = clockMinutesBetween(input.start, input.end);
    segments.push({ ...input, start, end, minutes, clockMinutes });
  }
  const first = segments[0];
  const last = segments.at(-1);
  if (!first || !last) throw new RangeError('A shift needs at least one part');
  return { ...duty, segments, start: first.start, end: last.end };
}

export type Clash = { first: string; second: string; minutes: number };

/** Shifts that overlap, in any job. Shifts that only touch do not clash. */
export function findClashes(duties: Duty[]): Clash[] {
  const sorted = duties.map(resolveDuty).sort((a, b) => a.start - b.start || a.end - b.end);
  const clashes: Clash[] = [];
  sorted.forEach((first, i) => {
    for (const second of sorted.slice(i + 1)) {
      if (second.start >= first.end) break;
      const minutes = Math.min(first.end, second.end) - second.start;
      clashes.push({ first: first.id, second: second.id, minutes });
    }
  });
  return clashes;
}

/** Start and end counted on the clock faces. Never early by more than the clock change. */
function roughly(duty: Duty): { start: number; end: number } {
  const start =
    dayNumber(duty.date) * 1440 + (clockMinutesBetween('00:00', duty.segments[0]!.start) % 1440);
  let end = start;
  let time = duty.segments[0]!.start;
  for (const segment of duty.segments) {
    end += time === segment.start ? 0 : clockMinutesBetween(time, segment.start);
    end += clockMinutesBetween(segment.start, segment.end);
    time = segment.end;
  }
  // A part that ends in the hour skipped in March ends later than its clock time says. That can
  // push the next part to the day after.
  if (duty.segments.length > 1 && duty.date.slice(5, 7) === '03') end += 1440;
  return { start, end };
}

/** The same answer as `findClashes`, without working out exact times for shifts far apart. */
export function findClashesQuickly(duties: Duty[]): Clash[] {
  /** More than a clock change can move a shift by. In minutes. */
  const margin = 3 * 60;
  const sorted = duties
    .map((duty) => ({ duty, ...roughly(duty) }))
    .sort((a, b) => a.start - b.start);
  const near = new Set<Duty>();
  sorted.forEach((first, i) => {
    for (const second of sorted.slice(i + 1)) {
      if (second.start >= first.end + margin) break;
      near.add(first.duty).add(second.duty);
    }
  });
  return findClashes(duties.filter((duty) => near.has(duty)));
}

export type ClockQuestion = { part: number; edge: 'start' | 'end'; kind: 'repeated' | 'skipped' };
/** Times to ask about, because on that night the clock shows them twice, or not at all. */
export function clockQuestions(duty: Duty): ClockQuestion[] {
  const { segments } = resolveDuty(duty);
  return segments.flatMap((segment, part) =>
    (['start', 'end'] as const).flatMap((edge): ClockQuestion[] => {
      const { date, time } = wallClock(segment[edge]);
      const wanted = duty.segments[part]![edge];
      if (time !== wanted) return [{ part, edge, kind: 'skipped' }];
      // A part that follows straight on is at the same moment as the end before it.
      if (edge === 'start' && segment.start === segments[part - 1]?.end) return [];
      return clockChange(date, time) === 'repeated' ? [{ part, edge, kind: 'repeated' }] : [];
    }),
  );
}
