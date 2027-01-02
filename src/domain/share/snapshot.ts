import { toMinute, wallClock } from '../time/london';
import { addDays, daysBetween } from '../time/periods';

/** When somebody is at work, in whole minutes since 1970. */
export type Busy = { start: number; end: number };
/** All that is sent to compare rotas: a name, the dates covered and when that person is at work. */
export type Snapshot = { name: string; from: string; to: string; busy: Busy[] };

const START = 'MSWC1';
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const MOST_DAYS = 400;
const plain = (time: string) => time.replace(':', '');
const clock = (time: string) => `${time.slice(0, 2)}:${time.slice(2)}`;
const nextEnd = (date: string, from: string, to: string) => (to > from ? date : addDays(date, 1));

/**
 * Small enough for a QR code. Each different working day is written once, then one or two letters
 * say which it is for every date: `MSWC1|2027-01-04|Sam|0700-1430,2100-0700|AA.B`.
 */
export function writeSnapshot({ name, from, to, busy }: Snapshot): string {
  const days = Array.from({ length: daysBetween(from, to) + 1 }, () => [] as string[]);
  // A night that began the day before starts at midnight here, as its own date is not sent.
  const midnight = toMinute(from, '00:00');
  const sent = busy.map(({ start, end }) =>
    start < midnight && end > midnight ? { start: midnight, end } : { start, end },
  );
  for (const { start, end } of sent.sort((a, b) => a.start - b.start)) {
    const [first, last] = [wallClock(start), wallClock(end)];
    const day = days[daysBetween(from, first.date)];
    if (!day) continue;
    const more = daysBetween(nextEnd(first.date, first.time, last.time), last.date);
    day.push(`${plain(first.time)}-${plain(last.time)}${more > 0 ? `~${more}` : ''}`);
  }
  const each = days.map((parts) => parts.join('+'));
  const kinds = [...new Set(each.filter((day) => day !== ''))];
  const width = kinds.length > LETTERS.length ? 2 : 1;
  const codeOf = (kind: string) => {
    const at = kinds.indexOf(kind);
    if (at < 0) return '.'.repeat(width);
    const low = LETTERS[at % LETTERS.length]!;
    return width === 1 ? low : LETTERS[Math.floor(at / LETTERS.length)]! + low;
  };
  const safeName = encodeURIComponent(name.trim().slice(0, 40));
  return [START, from, safeName, kinds.join(','), each.map(codeOf).join('')].join('|');
}

/** Null for anything else. It can come from anywhere, so every part is checked. */
export function readSnapshot(text: string): Snapshot | null {
  const [start, from, name, kinds, codes, ...more] = text
    .replace(/^\ufeff/, '')
    .trim()
    .split('|');
  if (start !== START || more.length > 0 || kinds === undefined || !codes) return null;
  if (!from || !/^\d{4}-\d\d-\d\d$/.test(from)) return null;
  const real = new Date(`${from}T00:00:00Z`);
  if (Number.isNaN(real.getTime()) || !real.toISOString().startsWith(from)) return null;
  const list = kinds === '' ? [] : kinds.split(',');
  const width = list.length > LETTERS.length ? 2 : 1;
  const length = codes.length / width;
  if (!Number.isInteger(length) || length > MOST_DAYS) return null;
  const busy: Busy[] = [];
  for (let i = 0; i < length; i++) {
    const code = codes.slice(i * width, (i + 1) * width);
    if (code === '.'.repeat(width)) continue;
    const at = [...code].reduce((sum, letter) => sum * LETTERS.length + indexOf(letter), 0);
    const kind = list[at];
    if (kind === undefined) return null;
    for (const part of kind.split('+')) {
      const found = /^((?:[01]\d|2[0-3])[0-5]\d)-((?:[01]\d|2[0-3])[0-5]\d)(?:~([1-3]))?$/.exec(
        part,
      );
      if (!found) return null;
      const date = addDays(from, i);
      const [first, last] = [clock(found[1]!), clock(found[2]!)];
      const until = addDays(nextEnd(date, first, last), Number(found[3] ?? 0));
      busy.push({ start: toMinute(date, first), end: toMinute(until, last) });
    }
  }
  let shown: string;
  try {
    shown = decodeURIComponent(name ?? '');
  } catch {
    return null;
  }
  // Nothing that could upset the page, and no longer than the app itself would send.
  const tidy = [...shown.replace(/[\p{C}\s]+/gu, ' ').trim()].slice(0, 40).join('');
  return { name: tidy, from, to: addDays(from, length - 1), busy };
}
const indexOf = (letter: string) => {
  const at = LETTERS.indexOf(letter);
  return at < 0 ? Number.NaN : at;
};
