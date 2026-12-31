import { patternDays, type Pattern } from './pattern';

export type PatternRow = {
  id: string;
  patternId: string;
  date: string;
  template: string;
  /**
   * True once the user has touched it: edited, worked, swapped, cancelled or on leave.
   * A deleted shift must stay as a cancelled row, or it would come back.
   */
  locked: boolean;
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
}): { remove: PatternRow[]; add: PatternRow[] } {
  const { pattern, changeFrom, today, until } = options;
  const from = changeFrom > today ? changeFrom : today;
  const own = options.existing.filter((row) => row.patternId === pattern.id && row.date >= from);
  const wanted = new Map(patternDays(pattern, from, until).map((d) => [d.date, d.template]));
  const remove = own.filter((row) => !row.locked && wanted.get(row.date) !== row.template);
  const taken = new Set(own.filter((row) => !remove.includes(row)).map((row) => row.date));
  const add = [...wanted]
    .filter(([date]) => !taken.has(date))
    .map(([date, template]) => ({
      id: `${pattern.id}:${date}`,
      patternId: pattern.id,
      date,
      template,
      locked: false,
    }));
  return { remove, add };
}
