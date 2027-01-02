import type { Table } from './table';

const MOST_ROWS = 2000;
const MOST_COLUMNS = 400;

const plain = (text: string) =>
  text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(x?)([0-9a-f]+);/gi, (_, hex: string, code: string) =>
      String.fromCodePoint(Math.min(parseInt(code, hex ? 16 : 10), 0x10ffff)),
    )
    .replace(/&amp;/g, '&');
/** All the text inside some XML. Formatted cells have it in several pieces. */
const textIn = (xml: string) =>
  [...xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/g)]
    .map(([, text = '']) => plain(text))
    .join('');
const attribute = (tag: string, name: string) =>
  new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1] ?? null;

const columnOf = (ref: string) =>
  [...ref.replace(/\d+/g, '')].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0) - 1;

type Style = 'date' | 'time' | null;
/** Whether a number format shows a date or a time. */
function kindOf(format: string): Style {
  const code = format.replace(/"[^"]*"|\[[^\]]*\]|\\./g, '').toLowerCase();
  if (/[dy]/.test(code) || /mmm/.test(code)) return 'date';
  return /h/.test(code) ? 'time' : null;
}
const builtIn = (id: number): Style =>
  (id >= 14 && id <= 17) || id === 22
    ? 'date'
    : (id >= 18 && id <= 21) || (id >= 45 && id <= 47)
      ? 'time'
      : null;

function readStyles(xml: string): Style[] {
  const formats = new Map(
    [...xml.matchAll(/<numFmt\b[^>]*>/g)].map(([tag]) => [
      Number(attribute(tag, 'numFmtId')),
      kindOf(plain(attribute(tag, 'formatCode') ?? '')),
    ]),
  );
  const list = /<cellXfs\b[\s\S]*?<\/cellXfs>/.exec(xml)?.[0] ?? '';
  return [...list.matchAll(/<xf\b[^>]*>/g)].map(([tag]) => {
    const id = Number(attribute(tag, 'numFmtId'));
    return formats.get(id) ?? builtIn(id);
  });
}

/** Spreadsheets count dates in days, and times as part of a day. */
function showNumber(value: number, style: Style, from1904: boolean): string {
  if (!style) return String(value);
  const minutes = Math.round(value * 1440);
  const day = Math.floor(minutes / 1440);
  const rest = minutes - day * 1440;
  const time = `${String(Math.floor(rest / 60)).padStart(2, '0')}:${String(rest % 60).padStart(2, '0')}`;
  if (style === 'time' || day === 0) return time;
  const start = from1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30);
  const date = new Date(start + day * 86_400_000);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toISOString().slice(0, 10) + (rest === 0 ? '' : ` ${time}`);
}

export type Sheet = { name: string; table: Table };
/** The parts of an Excel file that are worth unpacking. */
export const spreadsheetPart =
  /^xl\/(workbook|sharedStrings|styles|worksheets\/[^/]+|_rels\/workbook)\.xml(\.rels)?$/;

/** Every sheet of an Excel file, given the text of each of its parts. Null if it is not one. */
export function readSpreadsheet(parts: Record<string, string>): Sheet[] | null {
  const open = (name: string) => parts[name] ?? '';
  const book = open('xl/workbook.xml');
  if (book === '') return null;
  const shared = [
    ...open('xl/sharedStrings.xml').matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g),
  ].map(([, xml = '']) => textIn(xml));
  const styles = readStyles(open('xl/styles.xml'));
  const from1904 = /date1904="(1|true)"/.test(book);
  const targets = new Map(
    [...open('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\b[^>]*>/g)].map(([tag]) => [
      attribute(tag, 'Id'),
      (attribute(tag, 'Target') ?? '').replace(/^\/?(xl\/)?/, 'xl/'),
    ]),
  );
  return [...book.matchAll(/<sheet\b[^>]*>/g)]
    .filter(([tag]) => !/state="(hidden|veryHidden)"/.test(tag))
    .map(([tag]) => {
      const xml = open(targets.get(attribute(tag, 'r:id')) ?? '');
      const table: Table = [];
      let row = -1;
      for (const [, rowTag, inside = ''] of xml.matchAll(
        /<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g,
      )) {
        row = Number(attribute(` ${rowTag}`, 'r') ?? row + 2) - 1;
        if (!(row >= 0) || row >= MOST_ROWS) break;
        let column = -1;
        for (const [, cellTag, body = ''] of inside.matchAll(
          /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g,
        )) {
          const ref = attribute(cellTag!, 'r');
          column = ref ? columnOf(ref) : column + 1;
          if (!(column >= 0) || column >= MOST_COLUMNS) break;
          const type = attribute(cellTag!, 't');
          const value = plain(/<v\b[^>]*>([\s\S]*?)<\/v>/.exec(body)?.[1] ?? '');
          const text =
            type === 's'
              ? (shared[Number(value)] ?? '')
              : type === 'inlineStr'
                ? textIn(body)
                : type === 'd'
                  ? value.slice(0, 10)
                  : type || value === ''
                    ? value
                    : showNumber(
                        Number(value),
                        styles[Number(attribute(cellTag!, 's'))] ?? null,
                        from1904,
                      );
          while (table.length <= row) table.push([]);
          const cells = table[row]!;
          while (cells.length < column) cells.push('');
          cells[column] = text;
        }
      }
      return { name: plain(attribute(tag, 'name') ?? ''), table };
    });
}
