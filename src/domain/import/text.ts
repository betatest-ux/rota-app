import { type PartDate, countWeekdays, readPartDate, splitAtWeekdays } from './dates';
import { type FoundRota, type Table, readTable } from './table';

/** Splits CSV, or cells copied from a spreadsheet. Quotes can hold commas and new lines. */
export function readDelimited(text: string, mark: string): Table {
  const rows: Table = [[]];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const letter = text[i]!;
    if (quoted) {
      if (letter !== '"') cell += letter;
      else if (text[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (letter === '"' && cell === '') quoted = true;
    else if (letter === mark) {
      rows.at(-1)!.push(cell);
      cell = '';
    } else if (letter === '\n' || letter === '\r') {
      if (letter === '\r' && text[i + 1] === '\n') i++;
      rows.at(-1)!.push(cell);
      cell = '';
      rows.push([]);
    } else cell += letter;
  }
  rows.at(-1)!.push(cell);
  return rows.filter((row) => row.some((each) => each.trim() !== ''));
}

/** The mark that splits the most lines into the same number of cells. */
export function guessMark(text: string): string | null {
  const scores = ['\t', ',', ';', '|'].map((mark) => {
    const sizes = readDelimited(text, mark).map((row) => row.length);
    const wide = sizes.filter((size) => size >= 3);
    return { mark, score: wide.length < 2 ? 0 : wide.length / sizes.length };
  });
  const best = scores.reduce((a, b) => (b.score > a.score ? b : a));
  return best.score >= 0.5 ? best.mark : null;
}

/** A message, an email or cells from a spreadsheet. */
export function readText(text: string, options: { today: string }): FoundRota | null {
  const mark = guessMark(text);
  const asTable = mark ? readTable(readDelimited(text, mark), options) : null;
  if (asTable) return asTable;
  // Columns made with spaces, as in an email or a PDF.
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '');
  const spaced = lines.map((line) => line.split(/\s{2,}/));
  if (spaced.filter((row) => row.length >= 4).length >= 2) {
    const found = readTable(spaced, options);
    if (found) return found;
  }
  let near: PartDate | undefined;
  const rows: Table = [];
  for (const line of lines) {
    // WhatsApp puts when it was sent, and who by, in front.
    const said = line.replace(
      /^\[?\d{1,2}\/\d{1,2}\/\d{2,4},? \d{1,2}:\d{2}(?::\d{2})?\]?(?: -)? [^:]{1,40}: /,
      '',
    );
    const pieces = countWeekdays(said) >= 3 ? splitAtWeekdays(said) : [said];
    for (const piece of pieces) {
      const read = readPartDate(piece);
      if (!read) continue;
      const title = /week|w\/?c|commencing|beginning|rota|month/i.test(read.rest);
      const wholeMonth = read.part.day === undefined && read.part.weekday === undefined;
      if ((title || wholeMonth) && rows.length === 0) near = read.part;
      else if (read.rest !== '') rows.push([dateText(read.part), read.rest]);
    }
  }
  return rows.length === 0 ? null : readTable(rows, { ...options, near });
}

const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const months = [
  ...['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
];
const dateText = ({ weekday, day, month, year }: PartDate) =>
  [
    weekday === undefined ? '' : weekdays[weekday],
    day ?? '',
    month === undefined ? '' : months[month - 1],
    year ?? '',
  ]
    .filter((part) => part !== '')
    .join(' ');
