import { dateOf, dayNumber } from '../calendar/grid';
import { wrap } from '../time/periods';

/** Each entry is a shift template, or null for a day off. A cycle can be any length. */
export type Cycle = (string | null)[];
export type Pattern = {
  id: string;
  cycle: Cycle;
  /** A date that is day 1 of the cycle. */
  anchor: string;
};

const run =
  (on: number, off: number) =>
  (shift: string): Cycle => [...Array<string>(on).fill(shift), ...Array<null>(off).fill(null)];
const blank = (weeks: number) => (): Cycle => Array<null>(weeks * 7).fill(null);

/** Starting points. Every one can be changed. Those that name weekdays start on a Monday. */
export const templates = {
  twoOnTwoOff: run(2, 2),
  fourOnFourOff: run(4, 4),
  twoTwoThree: (shift: string): Cycle =>
    [1, 1, 0, 0, 1, 1, 1, 0, 0, 1, 1, 0, 0, 0].map((on) => (on ? shift : null)),
  alternateWeekends: (shift: string): Cycle => [
    ...run(0, 5)(shift),
    shift,
    shift,
    ...run(0, 7)(shift),
  ],
  rollingTwoWeeks: blank(2),
  rollingThreeWeeks: blank(3),
  rollingFourWeeks: blank(4),
  /** A 24-hour duty, then days off. */
  oneDutyThreeOff: run(1, 3),
} satisfies Record<string, (shift: string) => Cycle>;

/** 0 is the first day of the cycle. */
export function dayOfCycle(pattern: Pattern, date: string): number {
  if (pattern.cycle.length === 0) throw new RangeError('A pattern needs at least one day');
  return wrap(dayNumber(date) - dayNumber(pattern.anchor), pattern.cycle.length);
}

/** For "which day of the cycle are you on?" */
export function anchorFor(date: string, day: number, cycleLength: number): string {
  if (!Number.isInteger(day) || day < 0 || day >= cycleLength) {
    throw new RangeError(`Not a day of the cycle: ${day}`);
  }
  return dateOf(dayNumber(date) - day);
}

export function patternDays(
  pattern: Pattern,
  from: string,
  until: string,
): { date: string; template: string }[] {
  const days: { date: string; template: string }[] = [];
  // An empty cycle is a pattern that has ended.
  if (pattern.cycle.length === 0) return days;
  let position = dayOfCycle(pattern, from);
  for (let day = dayNumber(from); day <= dayNumber(until); day++) {
    const template = pattern.cycle[position]!;
    if (template !== null) days.push({ date: dateOf(day), template });
    position = (position + 1) % pattern.cycle.length;
  }
  return days;
}

export function averageWeeklyMinutes(options: {
  workDays: number;
  cycleDays: number;
  minutesPerShift: number;
}): number {
  if (options.cycleDays < 1) throw new RangeError('A pattern needs at least one day');
  return (options.workDays * options.minutesPerShift * 7) / options.cycleDays;
}
