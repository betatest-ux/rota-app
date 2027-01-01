import { dateOf, dayNumber, weekStart } from '../calendar/grid';
import { type Cycle, anchorFor, dayOfCycle, templates } from './pattern';

/** A pattern while somebody is putting it together. */
export type Build = {
  cycle: Cycle;
  /** Counted in whole weeks that start on a Monday, rather than in days. */
  weeks: boolean;
  /** A date that is day 1 of the cycle. */
  anchor: string;
  /** The first day it applies to. */
  from: string;
};
export type TemplateId = keyof typeof templates;

/** Which templates name days of the week. */
export const weekly: Record<TemplateId, boolean> = {
  twoOnTwoOff: false,
  fourOnFourOff: false,
  twoTwoThree: true,
  alternateWeekends: true,
  rollingTwoWeeks: true,
  rollingThreeWeeks: true,
  rollingFourWeeks: true,
  oneDutyThreeOff: false,
};

const LONGEST = 366;
const WEEK = 7;
const unit = ({ weeks }: Pick<Build, 'weeks'>) => (weeks ? WEEK : 1);
const monday = (date: string) => dateOf(weekStart(dayNumber(date), 0));
const earlier = (date: string, days: number) => dateOf(dayNumber(date) - days);

export function build(template: TemplateId, shift: string, from: string): Build {
  const weeks = weekly[template];
  return { cycle: templates[template](shift), weeks, anchor: weeks ? monday(from) : from, from };
}

/** Which day or week of the pattern the first day falls in. The first is 0. */
export function position({ cycle, anchor, from, weeks }: Build): { at: number; of: number } {
  const size = unit({ weeks });
  const day = dayOfCycle({ id: '', cycle, anchor }, from);
  return { at: Math.floor(day / size), of: cycle.length / size };
}

const placed = (draft: Build, at: number): Build => {
  const { cycle, weeks, from } = draft;
  const anchor = weeks
    ? earlier(monday(from), at * WEEK)
    : anchorFor(from, at % cycle.length, cycle.length);
  return { ...draft, anchor };
};
export function move(draft: Build, by: number): Build {
  const { at, of } = position(draft);
  return placed(draft, (((at + by) % of) + of) % of);
}
export const setFrom = (draft: Build, from: string): Build =>
  placed({ ...draft, from }, position(draft).at);

/** One day or week longer or shorter, at the end. */
export function resize(draft: Build, by: 1 | -1): Build {
  const size = unit(draft);
  const length = draft.cycle.length + by * size;
  if (length < size || length > LONGEST) return draft;
  const { at } = position(draft);
  const extra = Array<null>(size).fill(null);
  const cycle = by === 1 ? [...draft.cycle, ...extra] : draft.cycle.slice(0, length);
  return placed({ ...draft, cycle }, at % (length / size));
}

export function countInWeeks(draft: Build, weeks: boolean): Build {
  if (!weeks) return { ...draft, weeks };
  const length = Math.ceil(draft.cycle.length / WEEK) * WEEK;
  const extra = Array<null>(length - draft.cycle.length).fill(null);
  return { ...draft, weeks, cycle: [...draft.cycle, ...extra], anchor: monday(draft.from) };
}
