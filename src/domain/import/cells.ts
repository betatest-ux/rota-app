/** What one box of a rota says. Anything the app is not sure of is left for the user to decide. */
export type Cell =
  | { kind: 'blank' }
  | { kind: 'off' }
  /** There is something in the box, but it could not be read. */
  | { kind: 'unread' }
  /** `check` is set when the times could be read in more than one way, such as 7.30 to 3.00. */
  | { kind: 'times'; ranges: { start: string; end: string }[]; code: string | null; check: boolean }
  | { kind: 'code'; code: string };

/** Stands for writing that could not be read. */
export const UNREAD = '?';

const TIME = '(\\d{1,2})(?:[:.h]?([0-5]\\d))?\\s*([ap])?\\.?(?:m\\b\\.?)?';
const RANGE = `(?<![\\d:])${TIME}\\s*(?:-|–|—|~|/|to|until|till|\\s)\\s*${TIME}(?![\\d:])`;

type Half = { hour: number; minute: string; half: string | undefined; plain: boolean };
/** Null if it is only a number, as in "7-3". */
function half(hour: string, minute: string | undefined, letter: string | undefined): Half | null {
  const number = Number(hour);
  if (minute === undefined && !letter) return null;
  if (number > 24 || (letter && (number < 1 || number > 12))) return null;
  const clock = letter ? (number % 12) + (letter.toLowerCase() === 'p' ? 12 : 0) : number % 24;
  // 07:30 is a 24-hour time. 7.30 could be either.
  const plain = !letter && hour.length === 1;
  return { hour: clock, minute: minute ?? '00', half: letter, plain };
}
/** Shorter or longer than this is not a likely shift. */
const LIKELY = { from: 3 * 60, to: 16 * 60 };
/**
 * Works out which half of the day is meant when it is not written, as in 7.30 to 3.00. False if
 * there is more than one likely answer.
 */
function settle(start: Half, end: Half): boolean {
  const hours = ({ hour, half: letter }: Half) =>
    letter || hour === 0 || hour > 12 ? [hour] : [hour % 24, (hour + 12) % 24];
  const length = (from: number, to: number) =>
    (to * 60 + Number(end.minute) - from * 60 - Number(start.minute) + 1440) % 1440;
  const likely = hours(start)
    .flatMap((from) => hours(end).map((to) => [from, to] as const))
    .filter(([from, to]) => length(from, to) >= LIKELY.from && length(from, to) <= LIKELY.to);
  if (likely.length === 1) {
    [start.hour, end.hour] = likely[0]!;
    return true;
  }
  // 7.30 to 3.00 is far more often the afternoon than a 19 and a half hour shift.
  if (end.plain && end.hour < 12 && length(start.hour, end.hour) > LIKELY.to) end.hour += 12;
  return false;
}
const show = ({ hour, minute }: Half) => `${String(hour).padStart(2, '0')}:${minute}`;

const offWords = new Set([
  ...['OFF', 'O', 'DO', 'D/O', 'RD', 'R/D', 'RDO', 'REST', 'REST DAY', 'DAY OFF', 'NOT WORKING'],
  ...['-', '–', '—', '/', 'X', 'NIL', 'N/A'],
]);

/**
 * A code as the app compares them: E, LD, SI. In a picture a capital I looks the same as a small L,
 * so SI, the sleep-in, comes back as "Sl".
 */
export function tidyCode(text: string): string {
  // Left as an unknown code to ask about, rather than dropped and taken for another one.
  const letters = text.trim().replace(/^([A-Z])[l|!]$/, '$1I');
  const trimmed = letters.replace(/^[\s"'‘’“”«.,:;()[\]|_]+|[\s"'‘’“”«.,:;()[\]|_]+$/g, '');
  const joined = trimmed.replace(/\s+/g, ' ');
  return joined.replace(/^([A-Z]{2})l$/, '$1I').toUpperCase();
}

export function readCell(text: string): Cell {
  // Part of the box could not be read, so what it says is not to be trusted.
  if (new RegExp(`(^|\\s)\\${UNREAD}(\\s|$)`).test(text)) return { kind: 'unread' };
  const ranges: { start: string; end: string }[] = [];
  let check = false;
  const rest = text.replace(
    new RegExp(RANGE, 'gi'),
    (
      whole: string,
      h1: string,
      m1?: string,
      l1?: string,
      h2?: string,
      m2?: string,
      l2?: string,
    ) => {
      const [start, end] = [half(h1, m1, l1), half(h2!, m2, l2)];
      if (!start || !end) return whole;
      if ((start.plain || end.plain) && !settle(start, end)) check = true;
      ranges.push({ start: show(start), end: show(end) });
      return ' ';
    },
  );
  const code = tidyCode(rest);
  if (ranges.length > 0) return { kind: 'times', ranges, code: code === '' ? null : code, check };
  const bare = text.trim();
  if (bare === '') return { kind: 'blank' };
  if (offWords.has(bare.toUpperCase()) || offWords.has(code)) return { kind: 'off' };
  return code === '' ? { kind: 'blank' } : { kind: 'code', code };
}
