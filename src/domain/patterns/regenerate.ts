import { patternDays, type Pattern } from './pattern';

export type PatternRow = {
  id: string;
  patternId: string;
  /** The day of the pattern it fills, which the user may have moved it away from. */
  date: string;
  template: string;
  /**
   * True once the user has touched it: edited, worked, swapped, cancelled or on leave.
   * A deleted shift must stay as a cancelled row, or it would come back.
   */
  locked: boolean;
};
export type PatternChange = {
  remove: PatternRow[];
  add: { date: string; template: string }[];
  /** Still a working day, with another shift. The same row is kept, so it remembers what it was. */
  replace: { row: PatternRow; template: string }[];
  /** Shifts the user changed, which the pattern would now have otherwise. They stay. */
  kept: PatternRow[];
  /** Days left alone because there is another shift then. */
  taken: string[];
};

/**
 * What a pattern change would do, for the preview. Nothing is applied here.
 * Shifts before today or before the change date are never touched, nor are locked ones.
 */
export function regeneratePattern(options: {
  pattern: Pattern;
  existing: PatternRow[];
  changeFrom: string;
  today: string;
  until: string;
  /** Whether a shift the user added is in the way. */
  isTaken?: (date: string, template: string) => boolean;
}): PatternChange {
  const { pattern, changeFrom, today, until, isTaken = () => false } = options;
  const from = changeFrom > today ? changeFrom : today;
  const wanted = new Map(patternDays(pattern, from, until).map((d) => [d.date, d.template]));
  const change: PatternChange = { remove: [], add: [], replace: [], kept: [], taken: [] };
  for (const row of options.existing) {
    if (row.patternId !== pattern.id || row.date < from) continue;
    const template = wanted.get(row.date);
    wanted.delete(row.date);
    if (template === row.template) continue;
    if (row.locked) change.kept.push(row);
    else if (template === undefined) change.remove.push(row);
    else change.replace.push({ row, template });
  }
  for (const [date, template] of wanted) {
    if (isTaken(date, template)) change.taken.push(date);
    else change.add.push({ date, template });
  }
  return change;
}
