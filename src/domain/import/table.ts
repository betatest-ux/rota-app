import { addDays, daysBetween } from '../time/periods';
import { type Cell, UNREAD, readCell } from './cells';
import { type PartDate, readPartDate, resolveDates } from './dates';

/** Rows of boxes, as on the page. Every format is turned into one of these. */
export type Table = string[][];
export type FoundDay = { date: string; text: string; cell: Cell; note?: string };
/** `name` is empty when the rota is only for one person. */
export type FoundPerson = { name: string; days: FoundDay[] };
export type FoundRota = {
  people: FoundPerson[];
  first: string;
  last: string;
  /** False when the dates are only a suggestion, as with "Mon" to "Sun". */
  sure: boolean;
};

type Options = { today: string; near?: PartDate };
const at = (table: Table, row: number, column: number) => (table[row]?.[column] ?? '').trim();
const join = (parts: string[]) => parts.filter((part) => part !== '').join(' ');

/** Turns rows into columns. */
export const turn = (table: Table): Table =>
  Array.from({ length: Math.max(0, ...table.map((row) => row.length)) }, (_, column) =>
    table.map((_, row) => at(table, row, column)),
  );

/** A name or a heading, without the mark for a line of it that could not be read. */
const clean = (text: string) =>
  join(text.split(' ').filter((word) => word !== UNREAD)) || text.trim();

const nameTitles = {
  name: /^(?:full |staff |employee(?:'s)? |carer(?:'s)? )?names?$/i,
  first: /^(?:first|given) ?names?$|^forenames?$/i,
  last: /^(?:last|family) ?names?$|^surnames?$/i,
};
/**
 * Which columns beside the dates have people's names. Without a heading it is the one that differs
 * most, as several people can have the same job title. Empty if there is no telling.
 */
function nameColumns(table: Table, width: number, headers: Set<number>): number[] {
  const columns = Array.from({ length: width }, (_, column) => column);
  const titled = (title: RegExp) =>
    columns.find((column) =>
      [...headers].some(
        (row) =>
          title.test(clean(at(table, row, column))) || title.test(at(table, row - 1, column)),
      ),
    );
  const name = titled(nameTitles.name);
  if (name !== undefined) return [name];
  const [first, last] = [titled(nameTitles.first), titled(nameTitles.last)];
  if (first !== undefined && last !== undefined) return [first, last];
  const different = columns.map((column) => {
    const own = table.flatMap((_, row) =>
      headers.has(row) ? [] : [clean(at(table, row, column))],
    );
    // Hours and staff numbers are all different too.
    return new Set(own.filter((text) => text !== '' && text !== UNREAD && !/\d/.test(text))).size;
  });
  const most = Math.max(0, ...different);
  return most === 0 ? [] : [different.indexOf(most)];
}

type Header = { row: number; columns: number[]; parts: PartDate[] };

/** The dates in a row, filling in any that could not be read between two that could. */
function headerOf(table: Table, row: number): Header | null {
  const found = (table[row] ?? []).flatMap((text, column) => {
    const read = readPartDate(text.trim());
    // "4 Jan, bring keys" is a note. A heading has the date and little else.
    return read && read.rest.length <= 4 ? [{ column, part: read.part }] : [];
  });
  // A heading is written the same way all along. A line of a list has a date, a day and a number.
  const shape = (part: PartDate) => Object.keys(part).sort().join();
  const shapes = found.map(({ part }) => shape(part));
  const common = shapes.filter((each) => each === usual(shapes)).length;
  if (common < 3 || common < found.length * 0.6) return null;
  // Numbers alone are only dates if they count up. Otherwise they are hours, or staff numbers.
  const counts = found.filter(
    ({ part }, i) => i > 0 && part.day === (found[i - 1]!.part.day ?? 0) + 1,
  );
  if (usual(shapes) === 'day' && counts.length < (found.length - 1) * 0.6) return null;
  return { row, columns: found.map(({ column }) => column), parts: found.map(({ part }) => part) };
}

/** A weekday row above or below a row of numbers is one heading in two parts. */
function mergeHeaders(headers: Header[]): { header: Header; rows: number[] }[] {
  const merged: { header: Header; rows: number[] }[] = [];
  for (const header of headers) {
    const last = merged.at(-1);
    const both =
      last && header.row === last.rows.at(-1)! + 1
        ? header.columns.filter((column) => last.header.columns.includes(column))
        : [];
    const clash = both.some((column) => {
      const a = last!.header.parts[last!.header.columns.indexOf(column)]!;
      const b = header.parts[header.columns.indexOf(column)]!;
      return (Object.keys(b) as (keyof PartDate)[]).some((key) => a[key] !== undefined);
    });
    if (!last || clash || both.length < Math.max(2, header.columns.length * 0.6)) {
      merged.push({ header, rows: [header.row] });
      continue;
    }
    const columns = [...new Set([...last.header.columns, ...header.columns])].sort((a, b) => a - b);
    const part = (each: Header, column: number) => each.parts[each.columns.indexOf(column)];
    last.header = {
      row: header.row,
      columns,
      parts: columns.map((column) => ({ ...part(last.header, column), ...part(header, column) })),
    };
    last.rows.push(header.row);
  }
  return merged;
}

/** The one there is most of. */
function usual<T>(values: T[]): T {
  const counts = new Map<T, number>();
  values.forEach((value) => counts.set(value, (counts.get(value) ?? 0) + 1));
  return [...counts].reduce((a, b) => (b[1] > a[1] ? b : a))[0];
}

/** Dates along the top and people down the side. There can be several weeks, one below another. */
function readAcross(table: Table, options: Options): FoundRota | null {
  const headers = table.map((_, row) => headerOf(table, row)).filter((header) => header !== null);
  const blocks = mergeHeaders(headers);
  if (blocks.length === 0) return null;
  const before = Math.min(...blocks.map(({ header }) => header.columns[0]!));
  const names = nameColumns(table, before, new Set(blocks.flatMap(({ rows }) => rows)));
  const people = new Map<string, FoundDay[]>();
  const all: string[] = [];
  let sure = true;
  let last: string | null = null;
  blocks.forEach(({ header, rows }, b) => {
    const { columns, parts } = header;
    const near = last ? readPartDate(addDays(last, 1))!.part : options.near;
    const resolved = resolveDates(parts, { today: options.today, near });
    if (!resolved) return;
    sure = sure && resolved.sure;
    const gaps = columns.slice(1).map((column, i) => ({
      wide: column - columns[i]!,
      days: daysBetween(resolved.dates[i]!, resolved.dates[i + 1]!),
    }));
    // How many columns a day has: two if start and finish have their own.
    const nextDay = gaps.filter(({ days }) => days === 1);
    const step = usual((nextDay.length > 0 ? nextDay : gaps).map(({ wide }) => wide));
    // A heading that could not be read still has a column, and its date follows from the rest.
    const days = columns.flatMap((column, i) => {
      const date = resolved.dates[i]!;
      const next = columns[i + 1];
      const missing = next === undefined ? 0 : (next - column) / step - 1;
      const gapDays = next === undefined ? 0 : daysBetween(date, resolved.dates[i + 1]!) - 1;
      const extra = missing > 0 && missing === gapDays ? missing : 0;
      return Array.from({ length: extra + 1 }, (_, k) => ({
        ...{ column: column + k * step, date: addDays(date, k) },
      }));
    });
    last = days.at(-1)!.date;
    all.push(...days.map(({ date }) => date));
    const end = blocks[b + 1]?.rows[0] ?? table.length;
    let name = '';
    for (let row = rows.at(-1)! + 1; row < end; row++) {
      const own = (table[row] ?? []).slice(0, days[0]!.column).map(clean);
      const label = join(own);
      const cells = days.map(({ column }) =>
        join(Array.from({ length: step }, (_, i) => at(table, row, column + i))),
      );
      if (label === '' && cells.every((text) => text === '')) continue;
      // A row with no name carries on from the one above, such as a second shift that day.
      const named = join(names.map((column) => own[column] ?? ''));
      if (named !== '') name = named;
      else if (label !== '') name = own.find((text) => text !== '' && !/^\d+$/.test(text)) ?? label;
      const known = people.get(name) ?? [];
      people.set(name, known);
      days.forEach(({ date }, i) => {
        const same = known.find((day) => day.date === date);
        if (!same) known.push({ date, text: cells[i]!, cell: readCell(cells[i]!) });
        else if (cells[i] !== '') {
          same.text = join([same.text, cells[i]!]);
          same.cell = readCell(same.text);
        }
      });
    }
  });
  if (people.size === 0) return null;
  return {
    people: [...people].map(([name, days]) => ({ name, days })),
    ...{
      first: all.reduce((a, b) => (a < b ? a : b)),
      last: all.reduce((a, b) => (a > b ? a : b)),
    },
    sure,
  };
}

const headings = {
  start: /^(start|from|begin|on|time in|in)\b/i,
  end: /^(finish|end|to|until|off|time out|out)\b/i,
  shift: /^(shift|duty|code|type|title|subject|event|hours worked|times?)\b/i,
  other:
    /^(break|notes?|comments?|hours|total|day|location|unit|home|site|where|role|paid|end date)\b/i,
};

/** Dates down the side. Either one person's shifts, or a column for each person. */
function readDown(table: Table, options: Options): FoundRota | null {
  const width = Math.max(0, ...table.map((row) => row.length));
  const dated = Array.from({ length: width }, (_, column) =>
    table.flatMap((_, row) => {
      const read = readPartDate(at(table, row, column));
      return read ? [{ row, ...read }] : [];
    }),
  );
  const most = Math.max(0, ...dated.map((rows) => rows.length));
  if (most === 0) return null;
  const column = dated.findIndex((rows) => rows.length === most);
  const rows = dated[column]!;
  // The day can have a column of its own, beside the date.
  const beside = dated.findIndex(
    (each, i) => i !== column && Math.abs(i - column) === 1 && each.length >= most * 0.6,
  );
  const parts = rows.map(({ row, part }) => {
    const other = dated[beside]?.find((each) => each.row === row);
    return other && other.rest === '' ? { ...other.part, ...part } : part;
  });
  const given = { ...options, repeats: true };
  let resolved = resolveDates(parts, given);
  if (!resolved) {
    // The newest can be first.
    const turned = resolveDates([...parts].reverse(), given);
    if (!turned) return null;
    resolved = { ...turned, dates: turned.dates.reverse() };
  }
  const { dates, sure } = resolved;

  const top = rows[0]!.row - 1;
  const titles = Array.from({ length: width }, (_, i) => (top < 0 ? '' : clean(at(table, top, i))));
  const isDate = (i: number) => i === column || i === beside;
  const list = titles.some((title) => headings.start.test(title) || headings.shift.test(title));
  const named = titles.flatMap((title, i) =>
    !isDate(i) && title !== '' && !headings.other.test(title) ? [{ title, i }] : [],
  );
  const of = (columns: number[] | null) =>
    rows
      .map(({ row, rest }, n): FoundDay => {
        const others = columns ?? titles.map((_, i) => i).filter((i) => !isDate(i));
        const text = join([columns ? '' : rest, ...others.map((i) => at(table, row, i))]);
        return { date: dates[n]!, text, cell: readCell(text) };
      })
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  let people: FoundPerson[];
  if (list) {
    const wanted = (['shift', 'start', 'end'] as const)
      .map((key) => titles.findIndex((title, i) => !isDate(i) && headings[key].test(title)))
      .filter((i) => i >= 0);
    people = [{ name: '', days: of(wanted) }];
  } else if (named.length >= 2) {
    people = named.map(({ title, i }) => ({ name: title, days: of([i]) }));
  } else people = [{ name: '', days: of(null) }];
  const ordered = [...dates].sort();
  return { people, first: ordered[0]!, last: ordered.at(-1)!, sure };
}

/** A date written above or beside the table, such as "Week commencing 4 January 2027". */
function dateNearby(table: Table): PartDate | undefined {
  for (const row of table.slice(0, 8)) {
    const words = join(row.map((text) => text.trim()));
    const filled = row.filter((text) => text.trim() !== '').length;
    const part = filled <= 2 ? readPartDate(words)?.part : undefined;
    if (part?.month !== undefined) return part;
  }
  return undefined;
}

/** Makes sense of a table, whichever way round it is. Null if it has no dates the app can read. */
export function readTable(table: Table, options: Options): FoundRota | null {
  const near = options.near ?? dateNearby(table);
  const given = { ...options, near };
  return readAcross(table, given) ?? readDown(table, given);
}

/** Moves the whole rota, when the user says which day it really starts on. */
export function moveRota(rota: FoundRota, first: string): FoundRota {
  const by = daysBetween(rota.first, first);
  return {
    people: rota.people.map(({ name, days }) => ({
      name,
      days: days.map((day) => ({ ...day, date: addDays(day.date, by) })),
    })),
    ...{ first, last: addDays(rota.last, by), sure: true },
  };
}

const nameKey = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^\p{L}\d]+/gu, ' ')
    .trim();
/** The same person, even if the app read a letter or two of their name differently. */
export function isSameName(a: string, b: string): boolean {
  const [one, two] = [nameKey(a), nameKey(b)];
  if (one === two) return one !== '';
  const most = Math.max(one.length, two.length);
  if (most < 6) return false;
  // How many letters would have to change.
  let row = Array.from({ length: two.length + 1 }, (_, i) => i);
  for (let i = 1; i <= one.length; i++) {
    const next = [i];
    for (let j = 1; j <= two.length; j++) {
      const swap = row[j - 1]! + (one[i - 1] === two[j - 1] ? 0 : 1);
      next.push(Math.min(row[j]! + 1, next[j - 1]! + 1, swap));
    }
    row = next;
  }
  return row[two.length]! <= (most < 12 ? 1 : 2);
}

/** Puts the pages of a PDF, or the sheets of a spreadsheet, together. */
export function joinRotas(rotas: FoundRota[]): FoundRota | null {
  const [first, ...others] = rotas;
  if (!first) return null;
  const people = first.people.map(({ name, days }) => ({ name, days: [...days] }));
  for (const rota of others) {
    for (const { name, days } of rota.people) {
      const known = people.find((person) => nameKey(person.name) === nameKey(name));
      if (!known) {
        people.push({ name, days: [...days] });
        continue;
      }
      // A page that has been copied to the next one says the same again.
      const has = new Set(known.days.map(({ date, text }) => `${date} ${text}`));
      known.days.push(...days.filter(({ date, text }) => !has.has(`${date} ${text}`)));
    }
  }
  const all = [first, ...others];
  return {
    people,
    first: all.reduce((least, rota) => (rota.first < least ? rota.first : least), first.first),
    last: all.reduce((most, rota) => (rota.last > most ? rota.last : most), first.last),
    sure: all.every(({ sure }) => sure),
  };
}
