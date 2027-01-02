import { addDays, weekday } from '../time/periods';
import { toMinute, wallClock } from '../time/london';
import { type Cell, readCell, tidyCode } from './cells';
import type { FoundDay, FoundRota } from './table';

type Property = { value: string; day: boolean };
type When = { date: string; time: string | null };

const MOST = 400;
const unescape = (text: string) =>
  text.replace(/\\([nN,;\\])/g, (_, letter: string) =>
    letter.toLowerCase() === 'n' ? ' ' : letter,
  );

function readWhen({ value, day }: Property): When | null {
  const found = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(value);
  if (!found) return null;
  const [, y, m, d, hour, minute, , utc] = found;
  const date = `${y}-${m}-${d}`;
  if (day || hour === undefined) return { date, time: null };
  if (utc) return wallClock(Math.floor(Date.parse(`${date}T${hour}:${minute}:00Z`) / 60_000));
  // Times in any other zone are kept as they are written.
  return { date, time: `${hour}:${minute}` };
}

const dayCodes = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
/** The dates of an event that repeats every few days or weeks, or null for anything harder. */
function repeats(rule: string, first: string, until: string): string[] | null {
  const parts = Object.fromEntries(rule.split(';').map((part) => part.split('='))) as Record<
    string,
    string
  >;
  const { FREQ, INTERVAL = '1', COUNT, UNTIL, BYDAY } = parts;
  const every = Number(INTERVAL);
  const extras = Object.keys(parts).some(
    (key) => !['FREQ', 'INTERVAL', 'COUNT', 'UNTIL', 'BYDAY', 'WKST'].includes(key),
  );
  if (extras || !(every >= 1) || (FREQ !== 'DAILY' && FREQ !== 'WEEKLY')) return null;
  const days = BYDAY?.split(',').map((code) => dayCodes.indexOf(code)) ?? [weekday(first)];
  if (days.includes(-1)) return null;
  const end = UNTIL ? `${UNTIL.slice(0, 4)}-${UNTIL.slice(4, 6)}-${UNTIL.slice(6, 8)}` : until;
  const last = end < until ? end : until;
  const found: string[] = [];
  const monday = addDays(first, -weekday(first));
  const most = Math.min(Number(COUNT ?? MOST), MOST);
  for (
    let i = 0, date = first;
    date <= last && found.length < most;
    i++, date = addDays(first, i)
  ) {
    const week = Math.floor((weekday(first) + i) / 7);
    const on =
      FREQ === 'DAILY'
        ? i % every === 0 && (!BYDAY || days.includes(weekday(date)))
        : date >= monday && week % every === 0 && days.includes(weekday(date));
    if (on) found.push(date);
  }
  return found;
}

/**
 * Reads a calendar file. Each event becomes a day with its times and name. `skipped` counts events
 * that repeat in a way the app cannot follow.
 */
export function readCalendarFile(
  text: string,
  options: { today: string },
): { rota: FoundRota; skipped: number } | null {
  if (!/BEGIN:VCALENDAR/i.test(text)) return null;
  // Long lines are folded: the next one starts with a space.
  const lines = text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
  const days: FoundDay[] = [];
  let skipped = 0;
  let event: Record<string, Property> | null = null;
  /** Days a repeating event is not on, by the id of the event: taken off, or moved elsewhere. */
  const without = new Map<string, Set<string>>();
  const leaveOut = (id: string, when: When | null) => {
    if (when) without.set(id, (without.get(id) ?? new Set()).add(when.date));
  };
  const events: { id: string; event: Record<string, Property> }[] = [];
  let off: string[] = [];
  const until = addDays(options.today, 365);
  for (const line of lines) {
    const found = /^([A-Z-]+)((?:;[^:"]*(?:"[^"]*"[^:"]*)*)?):(.*)$/i.exec(line);
    if (!found) continue;
    const [, name, more, value] = found as unknown as [string, string, string, string];
    const key = name.toUpperCase();
    if (key === 'BEGIN' && value.toUpperCase() === 'VEVENT') {
      event = {};
      off = [];
    } else if (key === 'END' && value.toUpperCase() === 'VEVENT' && event) {
      // One with no id is never mixed up with another.
      const id = event.UID?.value ?? `none ${events.length}`;
      events.push({ id, event });
      off.forEach((value) => leaveOut(id, readWhen({ value, day: false })));
      const changed = event['RECURRENCE-ID'];
      if (changed) leaveOut(id, readWhen(changed));
      event = null;
    } else if (event && key === 'EXDATE') off.push(...value.split(','));
    else if (event) event[key] ??= { value, day: /VALUE=DATE(?:;|$)/i.test(more) };
  }
  for (const { id, event } of events) {
    const { DTSTART, DTEND, SUMMARY, RRULE, STATUS } = event;
    const start = DTSTART && readWhen(DTSTART);
    const end = DTEND && readWhen(DTEND);
    const title = unescape(SUMMARY?.value ?? '').trim();
    if (!start || STATUS?.value.toUpperCase() === 'CANCELLED') continue;
    const dates = RRULE ? repeats(RRULE.value.toUpperCase(), start.date, until) : [start.date];
    if (!dates) {
      skipped++;
      continue;
    }
    const length =
      start.time && end?.time
        ? toMinute(end.date, end.time) - toMinute(start.date, start.time)
        : null;
    // Something that lasts for days is not a shift.
    const timed = length !== null && length > 0 && length <= 1500;
    const code = tidyCode(title) || null;
    for (const date of dates) {
      if (RRULE && without.get(id)?.has(date)) continue;
      const ranges = [{ start: start.time ?? '', end: end?.time ?? '' }];
      const cell: Cell = timed ? { kind: 'times', ranges, code, check: false } : readCell(title);
      days.push({ date, text: title, cell });
    }
  }
  if (days.length === 0) return null;
  days.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return {
    rota: {
      people: [{ name: '', days }],
      first: days[0]!.date,
      last: days.at(-1)!.date,
      sure: true,
    },
    skipped,
  };
}
