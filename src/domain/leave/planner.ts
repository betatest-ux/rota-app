import { type Period, addDays } from '../time/periods';

export type LeaveIdea = {
  start: string;
  end: string;
  days: number;
  leaveMinutes: number;
  shifts: number;
};

/**
 * The longest runs of days off that some leave could give, best first, without overlaps.
 * `workMinutes` holds the working minutes of each date with a shift. A date in `blocked` is never
 * free, such as a shift in another job.
 */
export function bestLeave(options: {
  workMinutes: ReadonlyMap<string, number>;
  from: string;
  to: string;
  budgetMinutes: number;
  limit?: number;
  maxShifts?: number;
  blocked?: ReadonlySet<string>;
  /** Only ideas with some leave in this time. The days off around it can be outside. */
  within?: Period;
}): LeaveIdea[] {
  const { workMinutes, from, to, budgetMinutes, limit = 3 } = options;
  const { maxShifts = Infinity, blocked, within } = options;
  const ideas: LeaveIdea[] = [];
  for (let start = from; start <= to; start = addDays(start, 1)) {
    const idea: LeaveIdea = { start, end: start, days: 0, leaveMinutes: 0, shifts: 0 };
    let wanted = !within;
    for (let date = start; date <= to; date = addDays(date, 1)) {
      const minutes = workMinutes.get(date);
      if (blocked?.has(date)) break;
      if (idea.leaveMinutes + (minutes ?? 0) > budgetMinutes) break;
      if (minutes !== undefined && idea.shifts >= maxShifts) break;
      if (minutes !== undefined && within && date >= within.start && date <= within.end)
        wanted = true;
      idea.leaveMinutes += minutes ?? 0;
      if (minutes !== undefined) idea.shifts += 1;
      idea.days += 1;
      idea.end = date;
    }
    if (idea.shifts > 0 && wanted) ideas.push(idea);
  }
  ideas.sort(
    (a, b) => b.days - a.days || a.leaveMinutes - b.leaveMinutes || a.start.localeCompare(b.start),
  );
  const chosen: LeaveIdea[] = [];
  for (const idea of ideas) {
    const overlaps = chosen.some((other) => idea.start <= other.end && other.start <= idea.end);
    if (!overlaps && chosen.length < limit) chosen.push(idea);
  }
  return chosen;
}
