import { addDays, daysBetween, weekday as weekdayOf } from '../time/periods';

/** What a rota says about a date. Often only "Mon 4", or just "Mon". */
export type PartDate = { year?: number; month?: number; day?: number; weekday?: number };

const monthNames = [
  'jan',
  'feb',
  'mar',
  'apr',
  'may',
  'jun',
  'jul',
  'aug',
  'sep',
  'oct',
  'nov',
  'dec',
];
const dayNames = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const MONTH =
  '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const WEEKDAY =
  '(mon(?:day)?|tue(?:s(?:day)?)?|wed(?:s|nesday)?|thu(?:r(?:s(?:day)?)?)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)';
const DAY = '(\\d{1,2})(?:st|nd|rd|th)?';
const gap = '[\\s,.:-]*';
// A start time can look like a year: 2000-0800.
const YEAR = '(20\\d{2})(?!\\s*(?:-|–|—|to|until|till)\\s*\\d{1,2}(?:[:.]?\\d{2}|\\s*[ap]m)\\b)';
const find = (source: string) => new RegExp(source, 'i');

const named = (names: string[], text: string) => names.indexOf(text.slice(0, 3).toLowerCase());
const yearOf = (text: string | undefined) =>
  text === undefined ? undefined : Number(text) < 100 ? 2000 + Number(text) : Number(text);

type Form = { pattern: RegExp; read: (found: RegExpExecArray) => PartDate };
const forms: Form[] = [
  {
    pattern: find('\\b(\\d{4})-(\\d{2})-(\\d{2})(?:T[\\d:.]+Z?)?'),
    read: ([, y, m, d]) => ({ year: Number(y), month: Number(m), day: Number(d) }),
  },
  {
    // The day comes first in the UK. 01/25/2027 can only be American.
    // The same mark both times, or 7.30-15.00 would be a date.
    pattern: find('(?<![\\d.:])(\\d{1,2})([/.-])(\\d{1,2})\\2(\\d{4}|\\d{2})\\b(?![.:]\\d)'),
    read: ([, d, , m, y]) =>
      Number(m) > 12
        ? { year: yearOf(y), month: Number(d), day: Number(m) }
        : { year: yearOf(y), month: Number(m), day: Number(d) },
  },
  {
    pattern: find(`\\b${DAY}${gap}(?:of )?${MONTH}\\b(?:[\\s,.]*${YEAR})?`),
    read: ([, d, m, y]) => ({ day: Number(d), month: named(monthNames, m!) + 1, year: yearOf(y) }),
  },
  {
    pattern: find(`\\b${MONTH}[\\s.]+${DAY}\\b(?![:.]\\d)(?:[\\s,]+${YEAR})?`),
    read: ([, m, d, y]) => ({ day: Number(d), month: named(monthNames, m!) + 1, year: yearOf(y) }),
  },
  {
    pattern: find('(?<![\\d.:/])(\\d{1,2})/(\\d{1,2})\\b(?!/|[.:]\\d)'),
    read: ([, d, m]) => ({ day: Number(d), month: Number(m) }),
  },
  {
    pattern: find(`\\b${MONTH}[\\s,]+${YEAR}\\b`),
    read: ([, m, y]) => ({ month: named(monthNames, m!) + 1, year: Number(y) }),
  },
];
const weekdayThenDay = find(
  `\\b${WEEKDAY}${gap}${DAY}(?![\\d:.]|\\s*(?:am|pm|-|–|to)\\b)(?=\\D|$)`,
);
const dayThenWeekday = find(`(?:^|\\s)${DAY}\\s+${WEEKDAY}\\b`);
const weekdayOnly = find(`\\b${WEEKDAY}\\b\\.?`);
const dayOnly = find(`^\\s*${DAY}\\s*$`);

const possible = ({ month, day }: PartDate) =>
  (month === undefined || (month >= 1 && month <= 12)) &&
  (day === undefined || (day >= 1 && day <= 31));

/** Finds a date in some text, and what is left once it is taken out. */
export function readPartDate(text: string): { part: PartDate; rest: string } | null {
  const without = (found: RegExpExecArray, from = text) =>
    `${from.slice(0, found.index)} ${from.slice(found.index + found[0].length)}`;
  for (const { pattern, read } of forms) {
    const found = pattern.exec(text);
    if (!found) continue;
    const part = read(found);
    if (!possible(part)) continue;
    let rest = without(found);
    const name = weekdayOnly.exec(rest);
    if (name) {
      part.weekday = named(dayNames, name[1]!);
      rest = without(name, rest);
    }
    return { part, rest: tidy(rest) };
  }
  const both = weekdayThenDay.exec(text);
  if (both && possible({ day: Number(both[2]) })) {
    const part = { weekday: named(dayNames, both[1]!), day: Number(both[2]) };
    return { part, rest: tidy(without(both)) };
  }
  const turned = dayThenWeekday.exec(text);
  if (turned && possible({ day: Number(turned[1]) })) {
    const part = { weekday: named(dayNames, turned[2]!), day: Number(turned[1]) };
    return { part, rest: tidy(without(turned)) };
  }
  const name = weekdayOnly.exec(text);
  if (name) return { part: { weekday: named(dayNames, name[1]!) }, rest: tidy(without(name)) };
  const number = dayOnly.exec(text);
  return number && possible({ day: Number(number[1]) })
    ? { part: { day: Number(number[1]) }, rest: '' }
    : null;
}
const tidy = (text: string) => text.replace(/^[\s:,.;|–-]+|[\s:,;|]+$/g, '').replace(/\s+/g, ' ');

/** How many weekdays are named in some text. */
export const countWeekdays = (text: string) =>
  text.match(new RegExp(`\\b${WEEKDAY}\\b`, 'gi'))?.length ?? 0;
/** Splits "Mon E, Tue LD" into a piece for each day. */
export const splitAtWeekdays = (text: string) =>
  text
    .split(new RegExp(`(?=\\b${WEEKDAY.replace('(', '(?:')}\\b)`, 'i'))
    .filter((piece) => countWeekdays(piece) > 0);

const fits = (date: string, { year, month, day, weekday }: PartDate) =>
  (year === undefined || Number(date.slice(0, 4)) === year) &&
  (month === undefined || Number(date.slice(5, 7)) === month) &&
  (day === undefined || Number(date.slice(8)) === day) &&
  (weekday === undefined || weekdayOf(date) === weekday);

/** The date itself, if the rota gives all of it. Null if there is no such day. */
function wholeDate(part: PartDate): string | null {
  const { year, month, day } = part;
  if (year === undefined || month === undefined || day === undefined) return null;
  const date = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const real = new Date(`${date}T00:00:00Z`);
  const exists = !Number.isNaN(real.getTime()) && real.toISOString().startsWith(date);
  return exists && fits(date, part) ? date : null;
}

const LOOK = 400;
/** The soonest date that fits, from `from` on. */
function nextFit(from: string, part: PartDate, within: number): string | null {
  for (let i = 0; i <= within; i++) {
    const date = addDays(from, i);
    if (fits(date, part)) return date;
  }
  return null;
}

/**
 * Turns a run of part dates into real ones. It looks for the run nearest to today where every part
 * fits, so "Mon 4" to "Sun 10" finds the right month. `near` is a date found elsewhere on the page,
 * such as "Week commencing 4 January". A list `repeats`: it can have two shifts on one day, and whole
 * dates in any order.
 */
export function resolveDates(
  parts: PartDate[],
  options: { today: string; near?: PartDate; repeats?: boolean },
): { dates: string[]; sure: boolean } | null {
  const [first, ...others] = parts;
  if (!first) return null;
  const { today, near, repeats = false } = options;
  const run = (start: string): string[] | null => {
    const dates = [start];
    for (const part of others) {
      const from = repeats ? dates.at(-1)! : addDays(dates.at(-1)!, 1);
      const date =
        (repeats && wholeDate(part)) ||
        nextFit(from, part, part.day === undefined ? 6 : repeats ? 62 : 10);
      if (!date) return null;
      dates.push(date);
    }
    return dates;
  };
  const nearby = near && resolveNear(near, today);
  const whole = wholeDate(first);
  const middle = near?.year === undefined ? today : (nearby?.from ?? today);
  const around = Array.from({ length: 2 * LOOK + 1 }, (_, i) => addDays(middle, i - LOOK));
  const starts = (whole ? [whole] : around)
    .filter((date) => fits(date, first))
    .filter((date) => {
      if (!nearby || first.month !== undefined) return true;
      const days = daysBetween(nearby.from, date);
      return days >= 0 && days <= nearby.days;
    });
  // A rota is more often for the weeks to come than for those gone by.
  const distance = (date: string) => {
    const days = daysBetween(middle, date);
    return days >= 0 ? days : -2 * days;
  };
  const weekdaysOnly = parts.every(({ day }) => day === undefined);
  const runs = starts
    .map(run)
    .filter((dates) => dates !== null)
    .sort(
      (a, b) =>
        daysBetween(a[0]!, a.at(-1)!) - daysBetween(b[0]!, b.at(-1)!) ||
        distance(a[0]!) - distance(b[0]!),
    );
  const dates = runs[0];
  if (!dates) return near ? resolveDates(parts, { today, repeats }) : null;
  const fixed = parts.some(
    ({ month, day, weekday }) =>
      day !== undefined && (month !== undefined || weekday !== undefined),
  );
  return {
    dates,
    sure: fixed || (nearby !== undefined && !(weekdaysOnly && near?.day === undefined)),
  };
}

function resolveNear(near: PartDate, today: string): { from: string; days: number } | undefined {
  const whole = wholeDate(near);
  if (whole) return { from: whole, days: 6 };
  if (near.year !== undefined && near.month !== undefined && near.day === undefined)
    return { from: `${near.year}-${String(near.month).padStart(2, '0')}-01`, days: 30 };
  const starts = Array.from({ length: 2 * LOOK + 1 }, (_, i) => addDays(today, i - LOOK))
    .filter((date) => fits(date, near))
    .sort((a, b) => Math.abs(daysBetween(today, a)) - Math.abs(daysBetween(today, b)));
  if (near.day !== undefined) return starts[0] ? { from: starts[0], days: 6 } : undefined;
  if (near.month === undefined || !starts[0]) return undefined;
  return { from: `${starts[0].slice(0, 7)}-01`, days: 30 };
}
