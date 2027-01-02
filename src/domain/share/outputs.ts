/** A spreadsheet file. Excel needs the mark at the start to read £ and é correctly. */
export function csvFile(rows: (string | number)[][]): string {
  const cell = (value: string | number) => {
    if (typeof value === 'number') return String(value);
    // A spreadsheet would run a name that starts like a sum.
    const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
    return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return `\ufeff${rows.map((row) => row.map(cell).join(',')).join('\r\n')}\r\n`;
}

/** Times are whole minutes since 1970. */
export type SharedEvent = { id: string; title: string; start: number; end: number };

const stamp = (minute: number) =>
  new Date(minute * 60_000).toISOString().replace(/[-:]|\.\d+/g, '');
const escape = (text: string) => text.replace(/([\\;,])/g, '\\$1').replace(/\r?\n/g, '\\n');
const bytes = (letter: string) => {
  const code = letter.codePointAt(0)!;
  return code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x1_0000 ? 3 : 4;
};
/** Lines longer than 75 bytes carry on with a space at the start of the next. */
function fold(line: string): string {
  let [out, used] = ['', 0];
  for (const letter of line) {
    const size = bytes(letter);
    if (used + size > 75) {
      out += '\r\n ';
      used = 1;
    }
    out += letter;
    used += size;
  }
  return out;
}

/** A calendar file that any calendar app can open. The ids stop a second one adding events twice. */
export function calendarFile(events: SharedEvent[], options: { now: number; name: string }) {
  const lines = [
    ...['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SocialCareKit//My Shift Work Calendar//EN'],
    ...['CALSCALE:GREGORIAN', `X-WR-CALNAME:${escape(options.name)}`],
    ...events.flatMap(({ id, title, start, end }) => [
      'BEGIN:VEVENT',
      `UID:${id.replace(/[^\w.:-]/g, '')}@socialcarekit.com`,
      ...[`DTSTAMP:${stamp(options.now)}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`],
      ...[`SUMMARY:${escape(title)}`, 'END:VEVENT'],
    ]),
    'END:VCALENDAR',
  ];
  return `${lines.map(fold).join('\r\n')}\r\n`;
}
