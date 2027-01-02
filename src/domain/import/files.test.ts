import { readCalendarFile } from './ics';
import { readTable } from './table';
import { readSpreadsheet } from './xlsx';

const TODAY = '2027-01-01';

describe('a calendar file', () => {
  const event = (...lines: string[]) => ['BEGIN:VEVENT', ...lines, 'END:VEVENT'].join('\r\n');
  const read = (...events: string[]) =>
    readCalendarFile(['BEGIN:VCALENDAR', ...events, 'END:VCALENDAR', ''].join('\r\n'), {
      today: TODAY,
    });
  const shown = (found: ReturnType<typeof read>) =>
    found?.rota.people[0]!.days.map(({ date, cell }) => {
      if (cell.kind !== 'times')
        return `${date.slice(5)} ${cell.kind === 'code' ? cell.code : cell.kind}`;
      const [range] = cell.ranges;
      return `${date.slice(5)} ${range!.start}-${range!.end} ${cell.code}`;
    });

  test('times in London, in UTC and overnight', () => {
    const found = read(
      event(
        'SUMMARY:Night',
        'DTSTART;TZID=Europe/London:20270106T210000',
        'DTEND;TZID=Europe/London:20270107T070000',
      ),
      // Summer time is an hour ahead of UTC.
      event('SUMMARY:Early', 'DTSTART:20270701T063000Z', 'DTEND:20270701T140000Z'),
      event('SUMMARY:Late\\, kitchen', 'DTSTART;VALUE=DATE:20270105', 'DTEND;VALUE=DATE:20270106'),
      event('SUMMARY:Off sick', 'STATUS:CANCELLED', 'DTSTART:20270105T063000Z'),
    );
    expect(shown(found)).toEqual([
      ...['01-05 LATE, KITCHEN', '01-06 21:00-07:00 NIGHT', '07-01 07:30-15:00 EARLY'],
    ]);
    expect(found?.skipped).toBe(0);
  });
  test('folded lines, and properties with quotes', () => {
    const found = read(
      event(
        'SUMMARY;LANGUAGE=en:Long',
        '  day',
        'DTSTART;X-A="b:c;d":20270106T073000',
        'DTEND:20270106T200000',
      ),
    );
    expect(shown(found)).toEqual(['01-06 07:30-20:00 LONG DAY']);
  });
  test('events that repeat', () => {
    const at = ['DTSTART:20270104T073000', 'DTEND:20270104T150000', 'SUMMARY:E'];
    const dates = (...lines: string[]) =>
      shown(read(event(...at, ...lines)))?.map((day) => day.slice(0, 5));
    expect(dates('RRULE:FREQ=WEEKLY;BYDAY=MO,WE;COUNT=4')).toEqual([
      '01-04',
      '01-06',
      '01-11',
      '01-13',
    ]);
    expect(dates('RRULE:FREQ=WEEKLY;INTERVAL=2;UNTIL=20270201T000000Z')).toEqual([
      '01-04',
      '01-18',
      '02-01',
    ]);
    expect(dates('RRULE:FREQ=DAILY;INTERVAL=8;COUNT=3', 'EXDATE:20270112T073000')).toEqual([
      '01-04',
      '01-20',
    ]);
    expect(dates('RRULE:FREQ=WEEKLY')).toHaveLength(52);
  });
  test('one day of a repeating event that was moved, or taken off', () => {
    const file = (...events: string[]) =>
      ['BEGIN:VCALENDAR', ...events.map((each) => `BEGIN:VEVENT\n${each}\nEND:VEVENT`)].join('\n');
    const found = readCalendarFile(
      file(
        // The change can come before the event it belongs to.
        'UID:a\nRECURRENCE-ID;TZID=Europe/London:20270111T073000\nDTSTART:20270112T073000\nDTEND:20270112T150000\nSUMMARY:E',
        'UID:a\nDTSTART:20270104T073000\nDTEND:20270104T150000\nSUMMARY:E\nRRULE:FREQ=WEEKLY;COUNT=4',
        'UID:a\nRECURRENCE-ID:20270118T073000Z\nDTSTART:20270118T073000\nSTATUS:CANCELLED',
        'UID:b\nDTSTART:20270118T140000\nDTEND:20270118T220000\nSUMMARY:L',
      ),
      { today: '2027-01-01' },
    );
    expect(found?.rota.people[0]!.days.map(({ date, text }) => `${date.slice(8)} ${text}`)).toEqual(
      ['04 E', '12 E', '18 L', '25 E'],
    );
  });
  test('says how many it could not follow', () => {
    const found = read(
      event('DTSTART:20270104T073000', 'DTEND:20270104T150000', 'SUMMARY:E'),
      event('DTSTART:20270104T073000', 'SUMMARY:Pay', 'RRULE:FREQ=MONTHLY'),
      event('DTSTART:20270104T073000', 'SUMMARY:Odd', 'RRULE:FREQ=WEEKLY;BYDAY=1MO'),
    );
    expect(found).toMatchObject({ skipped: 2 });
  });
  test('something that lasts for days, has no end, or ends before it starts is not given times', () => {
    const found = read(
      event('DTSTART:20270104T073000', 'DTEND:20270108T073000', 'SUMMARY:AL'),
      event('DTSTART:20270105T073000', 'SUMMARY:TR'),
      event('DTSTART:20270106T073000', 'DTEND:20270106T070000', 'SUMMARY:E'),
      event('DTSTART:20270107T073000', 'DTEND:20270107T150000'),
      event('DTSTART:yesterday', 'SUMMARY:L'),
    );
    expect(shown(found)).toEqual([
      ...['01-04 AL', '01-05 TR', '01-06 E', '01-07 07:30-15:00 null'],
    ]);
  });
  test('weekdays only, and repeats it cannot follow', () => {
    const at = ['DTSTART:20270108T073000', 'DTEND:20270108T150000', 'SUMMARY:E'];
    const weekdays = read(event(...at, 'RRULE:FREQ=DAILY;BYDAY=MO,TU,WE,TH,FR;COUNT=3'));
    expect(shown(weekdays)?.map((day) => day.slice(0, 5))).toEqual(['01-08', '01-11', '01-12']);
    expect(read(event(...at, 'RRULE:FREQ=WEEKLY;INTERVAL=0'))).toBeNull();
    expect(read(event(...at, 'RRULE:FREQ=WEEKLY;BYSETPOS=1'))).toBeNull();
  });
  test('something else', () => {
    expect(readCalendarFile('hello', { today: TODAY })).toBeNull();
    expect(read(event('SUMMARY:No date'))).toBeNull();
  });
});

describe('a spreadsheet', () => {
  const book = (files: Record<string, string>) => ({
    'xl/workbook.xml':
      '<workbook><sheets><sheet name="Jan &amp; Feb" sheetId="1" r:id="rId1"/><sheet name="Old" state="hidden" sheetId="2" r:id="rId2"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels':
      '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="/xl/worksheets/sheet2.xml"/></Relationships>',
    ...files,
  });
  const styles =
    '<styleSheet><numFmts><numFmt numFmtId="170" formatCode="ddd\\ d&quot; of &quot;mmm"/><numFmt numFmtId="171" formatCode="[$-809]0.00&quot;h&quot;"/></numFmts><cellStyleXfs><xf numFmtId="14"/></cellStyleXfs><cellXfs><xf numFmtId="0"/><xf numFmtId="170"/><xf numFmtId="20"/><xf numFmtId="171"/></cellXfs></styleSheet>';

  test('reads dates, times, shared text and gaps', () => {
    const sheets = readSpreadsheet(
      book({
        'xl/styles.xml': styles,
        'xl/sharedStrings.xml':
          '<sst><si><t>Name</t></si><si><r><t>A</t></r><r><t xml:space="preserve">my &lt;3</t></r></si><si/></sst>',
        'xl/worksheets/sheet1.xml':
          '<worksheet><sheetData><row r="2"><c r="A2" t="s"><v>0</v></c><c r="C2" s="1"><v>46391</v></c></row>' +
          '<row r="3"><c r="A3" t="s"><v>1</v></c><c r="B3" s="2"><v>0.3125</v></c><c r="C3" t="inlineStr"><is><t>LD</t></is></c><c r="D3" s="3"><v>7.5</v></c><c r="E3" t="str"><f>A1</f><v>x</v></c><c r="F3"/></row></sheetData></worksheet>',
      }),
    );
    expect(sheets).toEqual([
      {
        name: 'Jan & Feb',
        table: [[], ['Name', '', '2027-01-04'], ['Amy <3', '07:30', 'LD', '7.5', 'x', '']],
      },
    ]);
  });
  test('the dates in a sheet make a rota', () => {
    const cells = [46391, 46392, 46393].map(
      (value, i) => `<c r="${'BCD'[i]}1" s="1"><v>${value}</v></c>`,
    );
    const row = ['Amy', 'E', 'L', 'N'].map(
      (text, i) => `<c r="${'ABCD'[i]}2" t="str"><v>${text}</v></c>`,
    );
    const [sheet] = readSpreadsheet(
      book({
        'xl/styles.xml': styles,
        'xl/worksheets/sheet1.xml': `<worksheet><sheetData><row r="1">${cells.join('')}</row><row r="2">${row.join('')}</row></sheetData></worksheet>`,
      }),
    )!;
    expect(readTable(sheet!.table, { today: TODAY })).toMatchObject({
      ...{ first: '2027-01-04', last: '2027-01-06', sure: true },
      people: [{ name: 'Amy' }],
    });
  });
  test('files that leave out where each box is, and dates counted from 1904', () => {
    const numbers = [
      ...['<c s="1"><v>44929</v></c>', '<c s="4"><v>44929.5</v></c>', '<c s="5"><v>1.25</v></c>'],
      ...['<c t="d"><v>2027-01-04T00:00:00</v></c>', '<c t="b"><v>1</v></c>'],
      ...['<c s="1"><v>1e300</v></c>', '<c t="s"><v>99</v></c>'],
      '<c t="inlineStr"><is><t>&#163;&#x26;</t></is></c>',
    ];
    const files = book({
      'xl/styles.xml': styles.replace(
        '</cellXfs>',
        '<xf numFmtId="22"/><xf numFmtId="46"/></cellXfs>',
      ),
      'xl/worksheets/sheet1.xml': `<worksheet><row>${numbers.join('')}</row><row/><row><c><v>2</v></c></row></worksheet>`,
    });
    files['xl/workbook.xml'] = files['xl/workbook.xml'].replace(
      '<sheets>',
      '<workbookPr date1904="1"/><sheets>',
    );
    expect(readSpreadsheet(files)![0]!.table).toEqual([
      ['2027-01-04', '2027-01-04 12:00', '06:00', '2027-01-04', '1', '1e+300', '', '£&'],
      [],
      ['2'],
    ]);
  });
  test('other and damaged files', () => {
    expect(readSpreadsheet({ 'a.txt': 'a' })).toBeNull();
    // A missing sheet and a silly row number.
    expect(readSpreadsheet(book({}))).toEqual([{ name: 'Jan & Feb', table: [] }]);
    const far = '<worksheet><row r="99999999"><c r="A1"><v>1</v></c></row></worksheet>';
    expect(readSpreadsheet(book({ 'xl/worksheets/sheet1.xml': far }))![0]!.table).toEqual([]);
  });
});
