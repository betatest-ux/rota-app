import { toMinute } from '../time/london';
import { addDays } from '../time/periods';

/** How long before, or a clock time on the day or some days before. */
export type Lead = { minutesBefore: number } | { daysBefore: number; time: string };
/** Something to be reminded about. Without a time it is a whole day, such as payday. */
export type Moment = { id: string; date: string; time: string | null };
export type Planned<R, M> = { rule: R; moment: M; at: number };

/** When a reminder is due, in minutes since 1970. Null if that would be too late to be any use. */
export function dueAt(lead: Lead, moment: Pick<Moment, 'date' | 'time'>): number | null {
  const start = moment.time === null ? null : toMinute(moment.date, moment.time);
  if ('minutesBefore' in lead) return start === null ? null : start - lead.minutesBefore;
  const at = toMinute(addDays(moment.date, -lead.daysBefore), lead.time);
  return start !== null && at >= start ? null : at;
}

/**
 * The next reminders, soonest first. Phones limit how many can wait at once, so `limit` keeps the
 * nearest, and `more` says that some were left out.
 */
export function planReminders<R extends { lead: Lead }, M extends Moment>(options: {
  rules: { rule: R; moments: M[] }[];
  now: number;
  limit: number;
}): { planned: Planned<R, M>[]; more: boolean } {
  const planned = options.rules
    .flatMap(({ rule, moments }) =>
      moments.map((moment) => ({ rule, moment, at: dueAt(rule.lead, moment) })),
    )
    .filter((each): each is Planned<R, M> => each.at !== null && each.at > options.now)
    .sort((a, b) => a.at - b.at);
  return { planned: planned.slice(0, options.limit), more: planned.length > options.limit };
}
