import { readPartDate, resolveDates, splitAtWeekdays } from './dates';

const TODAY = '2027-01-01';
const part = (text: string) => readPartDate(text)?.part ?? null;

test.each([
  ['2027-01-04', { year: 2027, month: 1, day: 4 }],
  ['04/01/2027', { year: 2027, month: 1, day: 4 }],
  ['4.1.27', { year: 2027, month: 1, day: 4 }],
  ['01/25/2027', { year: 2027, month: 1, day: 25 }],
  ['Monday 4th January 2027', { year: 2027, month: 1, day: 4, weekday: 0 }],
  ['Mon 4 Jan', { month: 1, day: 4, weekday: 0 }],
  ['Jan 4', { month: 1, day: 4 }],
  ['4/1', { month: 1, day: 4 }],
  ['Tues 5', { weekday: 1, day: 5 }],
  ['Fri8', { weekday: 4, day: 8 }],
  ['5 Weds', { weekday: 2, day: 5 }],
  ['Thursday', { weekday: 3 }],
  ['9th', { day: 9 }],
  ['January 2027', { month: 1, year: 2027 }],
  ['4 Jan 2027, 07:30-15:00', { year: 2027, month: 1, day: 4 }],
  ['7.30-15.00', null],
  ['7.30/3.00', null],
  ['Early', null],
  ['07:30-15:00', null],
  ['37.5', null],
  ['Sunita', null],
  ['45', null],
  ['', null],
])('reads %p', (text, expected) => expect(part(text)).toEqual(expected));

test('keeps what is left after the date', () => {
  expect(readPartDate('Mon 4 Jan: 07:30-15:00 Early')?.rest).toBe('07:30-15:00 Early');
  expect(readPartDate('Mon 7am-3pm')).toEqual({ part: { weekday: 0 }, rest: '7am-3pm' });
  expect(readPartDate('Mon 4 Jan 7.30-15.00')).toEqual({
    ...{ part: { weekday: 0, day: 4, month: 1 }, rest: '7.30-15.00' },
  });
  expect(readPartDate('Mon 7.30-15.00')).toEqual({ part: { weekday: 0 }, rest: '7.30-15.00' });
  // A start time is not a year, even at 8pm.
  for (const times of ['0730-1500', '2000-0800', '2000 to 8am']) {
    expect(readPartDate(`4 Jan ${times}`)).toEqual({ part: { day: 4, month: 1 }, rest: times });
    expect(readPartDate(`Jan 4 ${times}`)).toEqual({ part: { day: 4, month: 1 }, rest: times });
  }
  expect(readPartDate('Mon 07:00-15:00')).toEqual({ part: { weekday: 0 }, rest: '07:00-15:00' });
});

test('splits a line with several days', () => {
  expect(splitAtWeekdays('Your shifts: Mon E, Tues LD Wednesday off')).toEqual([
    'Mon E, ',
    'Tues LD ',
    'Wednesday off',
  ]);
});

describe('working out the dates', () => {
  const week = (from: number) =>
    ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((name, i) =>
      part(`${name} ${from + i}`)!,
    );
  test('finds the month from the weekdays', () => {
    const found = resolveDates(week(4), { today: TODAY });
    expect(found).toMatchObject({ sure: true });
    expect([found?.dates[0], found?.dates.at(-1)]).toEqual(['2027-01-04', '2027-01-10']);
    expect(resolveDates(week(1), { today: TODAY })?.dates[0]).toBe('2027-02-01');
  });
  test('goes past the end of a month and a year', () => {
    const parts = ['30', '31', '1', '2'].map((text) => part(text)!);
    expect(resolveDates(parts, { today: TODAY })).toEqual({
      dates: ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'],
      sure: false,
    });
    const full = ['31/12', '1/1'].map((text) => part(text)!);
    expect(resolveDates(full, { today: TODAY })?.dates).toEqual(['2026-12-31', '2027-01-01']);
  });
  test('uses a week or month written elsewhere', () => {
    const days = ['Mon', 'Tue'].map((text) => part(text)!);
    const near = part('w/c 18 January 2027')!;
    expect(resolveDates(days, { today: TODAY, near })).toEqual({
      dates: ['2027-01-18', '2027-01-19'],
      sure: true,
    });
    // Without one, it can only be a suggestion.
    expect(resolveDates(days, { today: TODAY })).toEqual({
      dates: ['2027-01-04', '2027-01-05'],
      sure: false,
    });
    const numbers = ['1', '2', '3'].map((text) => part(text)!);
    expect(resolveDates(numbers, { today: TODAY, near: { month: 3, year: 2027 } })).toEqual({
      dates: ['2027-03-01', '2027-03-02', '2027-03-03'],
      sure: true,
    });
  });
  test('a list can have two shifts on one day', () => {
    const parts = ['Mon 4', 'Mon 4', 'Wed 6'].map((text) => part(text)!);
    expect(resolveDates(parts, { today: TODAY, repeats: true })?.dates).toEqual([
      ...['2027-01-04', '2027-01-04', '2027-01-06'],
    ]);
  });
  test('whole dates are used as they are, however long ago and in any order', () => {
    const parts = ['06/01/2024', '04/01/2024', '20/09/2024'].map((text) => part(text)!);
    expect(resolveDates(parts, { today: TODAY, repeats: true })).toEqual({
      dates: ['2024-01-06', '2024-01-04', '2024-09-20'],
      sure: true,
    });
    const week = ['Mon', 'Tue', 'Wed'].map((text) => part(text)!);
    const near = { year: 2024, month: 1, day: 8 };
    expect(resolveDates(week, { today: TODAY, near })?.dates[0]).toBe('2024-01-08');
    const wrong = [{ year: 2024, month: 2, day: 31 }];
    expect(resolveDates(wrong, { today: TODAY, repeats: true })).toBeNull();
  });
  test('gives up on dates that cannot be', () => {
    expect(resolveDates([{ month: 2, day: 30 }], { today: TODAY })).toBeNull();
    expect(resolveDates([], { today: TODAY })).toBeNull();
  });
});
