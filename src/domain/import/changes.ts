import type { SegmentInput } from '../shifts/duty';
import { UNREAD } from './cells';
import { daysBetween } from '../time/periods';
import { type KnownType, type Meanings, type Wanted, keyOf, shiftFor } from './meanings';
import type { FoundDay } from './table';

export type ExistingShift = {
  id: string;
  date: string;
  status: 'planned' | 'worked' | 'swapped' | 'cancelled' | 'sick' | 'leave';
  shiftTypeId: string | null;
  segments: SegmentInput[];
  /** The user put it there or changed it by hand, and it is not as the last rota left it. */
  edited: boolean;
};
/** `edited` is set when it would undo something the user did, so they have to choose it. */
export type RotaChange = { edited: boolean } &
  /** `shiftId` is set when a shift that was cancelled is back on. */
  (
    | { kind: 'add'; date: string; wanted: Wanted; shiftId: string | null }
    | { kind: 'change'; date: string; wanted: Wanted; shiftId: string }
    /** `sure` is false when the rota says nothing for that day, rather than "off". */
    | { kind: 'remove'; date: string; shiftId: string; sure: boolean }
  );
export type Comparison = {
  changes: RotaChange[];
  /** How many shifts are already right. */
  same: number;
  /** Days left alone because you are on leave, off sick, or have said what you worked. */
  kept: string[];
  /** Boxes the app could not turn into a shift. The text is empty if it could not be read at all. */
  unread: { date: string; text: string }[];
};

const times = (segments: SegmentInput[]) =>
  segments.map(({ kind, start, end }) => `${kind} ${start} ${end}`).join();
const isSame = (shift: ExistingShift, wanted: Wanted) =>
  wanted.status === 'planned'
    ? times(shift.segments) === times(wanted.segments) &&
      wanted.newType === null &&
      (wanted.typeId === null || shift.shiftTypeId === wanted.typeId)
    : shift.status === wanted.status;

/** Works out what has changed since the last rota. Reading the same rota twice changes nothing. */
export function compareRota(
  days: FoundDay[],
  options: { meanings: Meanings; types: KnownType[]; existing: ExistingShift[] },
): Comparison {
  const { meanings, types, existing } = options;
  const result: Comparison = { changes: [], same: 0, kept: [], unread: [] };
  const byDate = new Map<string, FoundDay[]>();
  for (const day of days) byDate.set(day.date, [...(byDate.get(day.date) ?? []), day]);
  for (const [date, own] of [...byDate].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const wanted: Wanted[] = [];
    let [off, leaveAlone] = [false, false];
    for (const day of own) {
      if (day.cell.kind === 'unread') {
        result.unread.push({ date, text: day.text.replaceAll(UNREAD, ' ').trim() });
        leaveAlone = true;
        continue;
      }
      const key = keyOf(day.cell);
      const meaning = key === null ? null : (meanings[key] ?? { kind: 'skip' as const });
      if (day.cell.kind === 'off' || meaning?.kind === 'off') off = true;
      else if (meaning?.kind === 'skip') leaveAlone = true;
      else if (meaning) {
        const shift = shiftFor(day, meaning, types);
        if (shift) wanted.push(shift);
        else {
          result.unread.push({ date, text: day.text });
          leaveAlone = true;
        }
      }
    }
    const here = existing.filter((shift) => shift.date === date);
    const left = here.filter(({ status }) => status !== 'cancelled' && status !== 'swapped');
    const todo = wanted.filter((each) => {
      const at = left.findIndex((shift) => isSame(shift, each));
      if (at < 0) return true;
      left.splice(at, 1);
      result.same++;
      return false;
    });
    // Your own record of a day is worth more than the rota's.
    const settled = left.filter(({ status }) => status !== 'planned');
    if (settled.length > 0) {
      if (todo.length > 0) result.kept.push(date);
      continue;
    }
    const gone = here.filter(({ status }) => status === 'cancelled' || status === 'swapped');
    for (const each of todo) {
      const shift = left.shift();
      if (shift) {
        const { id, edited } = shift;
        result.changes.push({ kind: 'change', date, wanted: each, shiftId: id, edited });
        continue;
      }
      const back = gone.findIndex((old) => isSame({ ...old, status: 'planned' }, each));
      const old = back < 0 ? null : gone.splice(back, 1)[0]!;
      result.changes.push({
        ...{ kind: 'add', date, wanted: each },
        ...{ shiftId: old?.id ?? null, edited: old?.edited ?? false },
      });
    }
    if (leaveAlone) continue;
    const sure = off || wanted.length > 0;
    left.forEach(({ id, edited }) =>
      result.changes.push({ kind: 'remove', date, shiftId: id, sure, edited }),
    );
  }
  return result;
}

/** Shifts that have gone to another day in the same week or so, by the id of the one that goes. */
export function movesIn(
  changes: RotaChange[],
  existing: Pick<ExistingShift, 'id' | 'shiftTypeId'>[],
): Map<string, string> {
  const added = changes.filter((change) => change.kind === 'add');
  const moves = new Map<string, string>();
  for (const change of changes) {
    if (change.kind !== 'remove') continue;
    const type = existing.find(({ id }) => id === change.shiftId)?.shiftTypeId;
    const far = ({ date }: { date: string }) => Math.abs(daysBetween(change.date, date));
    const [nearest] = added
      .filter((add) => type && add.wanted.typeId === type && far(add) <= 7)
      .sort((a, b) => far(a) - far(b));
    if (!nearest) continue;
    added.splice(added.indexOf(nearest), 1);
    moves.set(change.shiftId, nearest.date);
  }
  return moves;
}
