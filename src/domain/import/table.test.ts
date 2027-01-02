import type { Cell } from './cells';
import {
  type FoundRota,
  type Table,
  isSameName,
  joinRotas,
  moveRota,
  readTable,
  turn,
} from './table';
import { readDelimited, readText } from './text';

const TODAY = '2027-01-01';
const words = (cell: Cell) =>
  cell.kind === 'times'
    ? [
        ...cell.ranges.map(({ start, end }) => `${start}-${end}`),
        ...(cell.code ? [cell.code] : []),
      ].join(' ')
    : cell.kind === 'code'
      ? cell.code
      : cell.kind === 'off'
        ? 'off'
        : '';
/** The days of one person, as "04 E, 05 LD". */
const days = (rota: FoundRota | null, name = '') =>
  rota?.people
    .find((person) => person.name === name)
    ?.days.map(({ date, cell }) => `${date.slice(8)} ${words(cell)}`.trim())
    .join(', ');
const read = (table: Table) => readTable(table, { today: TODAY });
const csv = (text: string) => read(readDelimited(text.trim(), ','));

const week = 'Mon 4,Tue 5,Wed 6,Thu 7,Fri 8,Sat 9,Sun 10';
const team = csv(`Oak House rota\nName,${week}\nAmy,E,LD,,OFF,SI,SI,AL\nBen,L,,N,N,N,,`);

describe('a table with dates along the top', () => {
  test('finds everybody and every day', () => {
    expect(team).toMatchObject({ first: '2027-01-04', last: '2027-01-10', sure: true });
    expect(days(team, 'Amy')).toBe('04 E, 05 LD, 06, 07 off, 08 SI, 09 SI, 10 AL');
    expect(days(team, 'Ben')).toBe('04 L, 05, 06 N, 07 N, 08 N, 09, 10');
  });
  test('leaves out totals, and uses the name rather than a number or job title', () => {
    const rota = csv(`No,Name,Role,${week},Total\n1,Amy,Senior,E,E,E,,,,,22.5\n2,Ben,,L,,,,,,,7.5`);
    expect(days(rota, 'Amy')).toBe('04 E, 05 E, 06 E, 07, 08, 09, 10');
    expect(rota?.people.map(({ name }) => name)).toEqual(['Amy', 'Ben']);
  });
  test('people with the same job title are not mixed up', () => {
    const rows = 'Senior,Amy,E,E,E\nSenior,Ben,L,L,L\nCare,Cai,N,N,N';
    for (const top of ['Role,Name', 'Team,Who', ',']) {
      const rota = csv(`${top},Mon 4,Tue 5,Wed 6\n${rows}`);
      expect(rota?.people.map(({ name }) => name)).toEqual(['Amy', 'Ben', 'Cai']);
      expect(days(rota, 'Ben')).toBe('04 L, 05 L, 06 L');
    }
    const both = csv(
      `First name,Surname,Mon 4,Tue 5,Wed 6\nAmy,Shah,E,E,E\nAmy,Jones,L,L,L\nCai,Shah,N,N,N`,
    );
    expect(both?.people.map(({ name }) => name)).toEqual(['Amy Shah', 'Amy Jones', 'Cai Shah']);
    const hours = csv(`Hours,Name,Mon 4,Tue 5,Wed 6\n37.5,Amy,E,E,E\n30h,Ben,L,L,L`);
    expect(hours?.people.map(({ name }) => name)).toEqual(['Amy', 'Ben']);
  });
  test('part of a name that could not be read does not spoil the rest', () => {
    const rota = csv(`Name,Mon 4 ?,Tue 5,Wed 6\nAmy ?,E,LD ?,N`);
    expect(days(rota, 'Amy')).toBe('04 E, 05, 06 N');
  });
  test('fills in a date that could not be read', () => {
    const rota = csv(`Name,Mon 4,T?? S,Wed 6,Thu 7\nAmy,E,L,N,N`);
    expect(days(rota, 'Amy')).toBe('04 E, 05 L, 06 N, 07 N');
  });
  test('reads weekdays and numbers on two lines', () => {
    const rota = csv(`January 2027,,,\n,Mon,Tue,Wed\n,11,12,13\nAmy,E,L,N`);
    expect(days(rota, 'Amy')).toBe('11 E, 12 L, 13 N');
    expect(rota?.sure).toBe(true);
  });
  test('reads start and finish in columns or rows of their own', () => {
    const columns = csv(
      `Name,Mon 4,,Tue 5,,Wed 6,\n,Start,Finish,Start,Finish,Start,Finish\nAmy,07:30,15:00,14:00,22:00,,`,
    );
    expect(days(columns, 'Amy')).toBe('04 07:30-15:00, 05 14:00-22:00, 06');
    const rows = csv(`Name,Mon 4,Tue 5,Wed 6\nAmy,07:30,14:00,\n,15:00,22:00,`);
    expect(days(rows, 'Amy')).toBe('04 07:30-15:00, 05 14:00-22:00, 06');
  });
  test('reads one week below another', () => {
    const rota = csv(
      `Week commencing 4 January 2027\nName,Mon,Tue,Wed\nAmy,E,,L\nWeek 2\nName,Mon,Tue,Wed\nAmy,,N,N`,
    );
    expect(days(rota, 'Amy')).toBe('04 E, 05, 06 L, 11, 12 N, 13 N');
  });
});

describe('a table with dates down the side', () => {
  test('a list of shifts for one person', () => {
    const rota = csv(
      `Date,Day,Shift,Start,Finish,Break,Notes\n04/01/2027,Mon,Early,07:30,15:00,30,Keys\n06/01/2027,Wed,Night,21:00,07:00,60,`,
    );
    expect(days(rota)).toBe('04 07:30-15:00 EARLY, 06 21:00-07:00 NIGHT');
  });
  test('a list with the newest first', () => {
    const rota = csv(`Date,Shift\n06/01/2024,N\n05/01/2024,L\n04/01/2024,E`);
    expect(rota).toMatchObject({ first: '2024-01-04', last: '2024-01-06' });
    expect(days(rota)).toBe('04 E, 05 L, 06 N');
    expect(days(csv(`Date,Shift\nWed 6 Jan,N\nTue 5 Jan,L\nMon 4 Jan,E`))).toBe('04 E, 05 L, 06 N');
  });
  test('times with dots beside the date', () => {
    const rota = csv(`04/01/2027,7.30-15.00\n05/01/2027,7.30-15.00\n06/01/2027,14.00-22.00`);
    expect(days(rota)).toBe('04 07:30-15:00, 05 07:30-15:00, 06 14:00-22:00');
  });
  test('a column for each person', () => {
    const rota = read(
      turn(readDelimited(`Date,${week}\nAmy,E,LD,,OFF,SI,SI,AL\nBen,L,,N,N,N,,`, ',')),
    );
    expect(days(rota, 'Amy')).toBe('04 E, 05 LD, 06, 07 off, 08 SI, 09 SI, 10 AL');
    expect(days(rota, 'Ben')).toBe('04 L, 05, 06 N, 07 N, 08 N, 09, 10');
  });
});

describe('a message', () => {
  const message = (text: string) => readText(text, { today: TODAY });
  test.each([
    [
      'lines',
      'Hi, your shifts:\nMon 4 Jan: 07:30-15:00\nWed 6 Jan - LD\nThu 7 Jan off',
      '04 07:30-15:00, 06 LD, 07 off',
    ],
    [
      'a week',
      'Week commencing 11 January\nMon E\nTues L\nWeds: 9pm-7am',
      '11 E, 12 L, 13 21:00-07:00',
    ],
    ['one line', '[02/01/2027, 10:15] Sam: Mon E, Tue LD, Wed off', '04 E, 05 LD, 06 off'],
    ['copied cells', `Name\t${week.replace(/,/g, '\t')}\nAmy\tE\tL\tN\t\t\t\t`, undefined],
    [
      'spaces',
      'Date          Shift    Start    Finish\n4 Jan 2027    Early    07:30    15:00\n5 Jan 2027    Late     14:00    22:00',
      '04 07:30-15:00 EARLY, 05 14:00-22:00 LATE',
    ],
  ])('%s', (_, text, expected) => {
    const rota = message(text);
    expect(rota).not.toBeNull();
    expect(days(rota)).toBe(expected);
  });
  test('the example in the app, and times with no mark in the middle', () => {
    const read_ = (text: string) => days(readText(text, { today: TODAY }));
    expect(read_('Mon 4 Jan 7.30-15.00, Tues off, Weds LD')).toBe('04 07:30-15:00, 05 off, 06 LD');
    expect(read_('Mon 4 Jan 0730-1500\nTue 5 Jan 1400-2200')).toBe(
      '04 07:30-15:00, 05 14:00-22:00',
    );
  });
  test('a message with no dates', () => {
    expect(message('See you soon!')).toBeNull();
    expect(message('')).toBeNull();
  });
});

test('CSV with quotes', () => {
  expect(readDelimited('a,"b, ""c""\nd",e\r\n\r\nf,,', ',')).toEqual([
    ['a', 'b, "c"\nd', 'e'],
    ['f', '', ''],
  ]);
});

test('no dates, no rota', () => {
  expect(csv('Name,Phone\nAmy,01234')).toBeNull();
  expect(read([])).toBeNull();
});

test('can be moved to the right week', () => {
  const moved = moveRota(team!, '2027-01-11');
  expect(moved).toMatchObject({ first: '2027-01-11', last: '2027-01-17', sure: true });
  expect(days(moved, 'Amy')).toBe('11 E, 12 LD, 13, 14 off, 15 SI, 16 SI, 17 AL');
});

test('knows a name again, even if a letter was read differently', () => {
  expect(isSameName('Amy Example', 'AMY  example.')).toBe(true);
  expect(isSameName('Amy Example', 'Arny Example')).toBe(true);
  expect(isSameName('Amy', 'Ann')).toBe(false);
  expect(isSameName('Amy Example', 'Ben Example')).toBe(false);
  expect(isSameName('', '')).toBe(false);
});

test('puts pages together', () => {
  const next = csv('Name,Mon 11,Tue 12,Wed 13\nAMY,N,,E\nCara,E,E,E');
  const all = joinRotas([team!, team!, next!])!;
  expect(all).toMatchObject({ first: '2027-01-04', last: '2027-01-13', sure: true });
  expect(all.people.map(({ name, days: own }) => `${name} ${own.length}`)).toEqual([
    'Amy 10',
    'Ben 7',
    'Cara 3',
  ]);
  expect(joinRotas([])).toBeNull();
});
