import { type SegmentInput, type SegmentKind, resolveDuty } from '../shifts/duty';
import { type Cell, tidyCode } from './cells';
import type { FoundDay } from './table';

export type NewType = { name: string; shortCode: string; colour: string; segments: SegmentInput[] };
/** What a code or some times on a rota mean. The user is asked once, then it is remembered. */
export type Meaning =
  | { kind: 'type'; id: string }
  /** Uses the times on the rota, for this sort of work. */
  | { kind: 'times'; as: SegmentKind }
  | { kind: 'new'; type: NewType }
  | { kind: 'off' }
  /** Leaves those days as they are. */
  | { kind: 'skip' };
export type Meanings = Record<string, Meaning>;

export type KnownType = {
  id: string;
  name: string;
  shortCode: string;
  hidden: boolean;
  segments: SegmentInput[];
  status: 'planned' | 'sick' | 'leave';
};
export type Question = {
  key: string;
  cell: Extract<Cell, { kind: 'times' | 'code' }>;
  dates: string[];
  /** Null until the user says. */
  meaning: Meaning | null;
};

const minuteOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
const showRanges = (ranges: { start: string; end: string }[]) =>
  ranges.map(({ start, end }) => `${start}-${end}`).join(',');
/** The same for every box that should get the same answer. Null if there is nothing to ask. */
export function keyOf(cell: Cell): string | null {
  if (cell.kind === 'code') return cell.code;
  if (cell.kind !== 'times') return null;
  return [showRanges(cell.ranges), cell.code].filter(Boolean).join(' ');
}

const bounds = (segments: SegmentInput[]) => ({
  start: segments[0]?.start,
  end: segments.at(-1)?.end,
});
const sameTimes = (type: KnownType, { start, end }: { start: string; end: string }) => {
  const own = bounds(type.segments);
  return own.start === start && own.end === end;
};

/** 2.00 to 10.00 is 14:00 to 22:00 as well, when the half of the day is not written. */
const sameOnClock = (type: KnownType, { start, end }: { start: string; end: string }) => {
  const own = bounds(type.segments);
  const same = (a: string | undefined, b: string) =>
    a !== undefined && (minuteOf(a) - minuteOf(b)) % 720 === 0;
  return same(own.start, start) && same(own.end, end);
};

/** What the app can tell for itself. Never a guess: null if there is any doubt. */
function work(cell: Question['cell'], types: KnownType[]): Meaning | null {
  const { code } = cell;
  const planned = types.filter((type) => !type.hidden);
  if (code !== null) {
    const byCode = planned.filter((type) => tidyCode(type.shortCode) === code);
    const named = planned.filter((type) => tidyCode(type.name) === code);
    const found = byCode.length > 0 ? byCode : named;
    const [only] = found;
    // The type's own times settle which half of the day is meant. Any others have to be checked.
    const clear =
      cell.kind === 'code' ||
      !cell.check ||
      (cell.ranges.length === 1 && only && sameOnClock(only, cell.ranges[0]!));
    if (found.length === 1 && clear) return { kind: 'type', id: found[0]!.id };
  }
  if (cell.kind === 'code') return null;
  const [range] = cell.ranges;
  if (!range) return null;
  if (cell.ranges.length === 1) {
    const found = planned.filter((type) => type.status === 'planned' && sameTimes(type, range));
    if (found.length === 1) return { kind: 'type', id: found[0]!.id };
    if (found.length > 1) return null;
  }
  if (cell.check) return null;
  // Overnight could be a waking night or a sleep-in, which are paid and counted differently.
  return cell.ranges.every(({ start, end }) => start < end) ? { kind: 'times', as: 'work' } : null;
}

/** Every different code and set of times on a rota, with what each means if the app knows. */
export function questionsFor(
  days: FoundDay[],
  types: KnownType[],
  remembered: Meanings = {},
): Question[] {
  const questions = new Map<string, Question>();
  for (const { date, cell } of days) {
    const key = keyOf(cell);
    if (key === null || (cell.kind !== 'times' && cell.kind !== 'code')) continue;
    const known = questions.get(key);
    if (known) {
      if (!known.dates.includes(date)) known.dates.push(date);
      continue;
    }
    const before = remembered[key];
    const gone = before?.kind === 'type' && !types.some(({ id }) => id === before.id);
    questions.set(key, {
      ...{ key, cell, dates: [date] },
      meaning: before && !gone ? before : work(cell, types),
    });
  }
  return [...questions.values()];
}

export type Wanted = {
  /** Null for work with times that match no shift type. */
  typeId: string | null;
  /** Set when the shift type has still to be made. */
  newType: NewType | null;
  status: 'planned' | 'sick' | 'leave';
  segments: SegmentInput[];
  note: string | null;
};

/** Times that overlap would otherwise be taken as carrying on the next day. */
const followOn = (segments: SegmentInput[]) =>
  segments.every(({ start }, i) => {
    const before = segments[i - 1];
    return !before || (minuteOf(start) - minuteOf(before.end) + 1440) % 1440 <= 720;
  });
const possible = (segments: SegmentInput[], date: string) => {
  try {
    resolveDuty({ id: '', jobId: '', date, segments });
    return true;
  } catch {
    return false;
  }
};

/** The shift one box asks for. Null if its times cannot be right. */
export function shiftFor(day: FoundDay, meaning: Meaning, types: KnownType[]): Wanted | null {
  const { cell, date } = day;
  let ranges = cell.kind === 'times' ? cell.ranges : [];
  const with_ = (segments: SegmentInput[], more: Partial<Wanted> = {}): Wanted | null =>
    followOn(segments) && possible(segments, date)
      ? {
          typeId: null,
          newType: null,
          status: 'planned',
          note: day.note ?? null,
          segments,
          ...more,
        }
      : null;
  if (meaning.kind === 'times')
    return ranges.length === 0
      ? null
      : with_(ranges.map((range) => ({ kind: meaning.as, ...range })));
  const type =
    meaning.kind === 'new'
      ? meaning.type
      : types.find((each) => meaning.kind === 'type' && each.id === meaning.id);
  if (!type) return null;
  const more: Partial<Wanted> =
    'id' in type ? { typeId: type.id, status: type.status } : { newType: type };
  const own = bounds(type.segments);
  if (cell.kind === 'times' && cell.check && ranges.length === 1 && 'id' in type)
    if (sameOnClock(type, ranges[0]!)) ranges = [{ start: own.start!, end: own.end! }];
  const [first] = ranges;
  const last = ranges.at(-1);
  // The type can have parts the rota does not show, such as a sleep-in between two shifts.
  if (!first || !last || (ranges.length === 1 && own.start === first.start && own.end === last.end))
    return with_(type.segments, more);
  const [part] = type.segments;
  if (type.segments.length === 1 && ranges.length === 1)
    return with_([{ ...part!, ...first }], more);
  return with_(
    ranges.map((range) => ({ kind: part?.kind ?? 'work', ...range })),
    more,
  );
}
