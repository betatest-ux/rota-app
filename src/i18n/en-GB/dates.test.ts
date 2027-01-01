import { calendar } from './calendar';
import * as dates from './dates';

test('a duty longer than a day says so', () => {
  const duty = (...times: [string, string][]) =>
    dates.shiftTimes(times.map(([start, end]) => ({ kind: 'work', start, end })));
  expect(duty(['21:00', '07:00'])).toBe('21:00 to 07:00');
  expect(duty(['14:00', '22:30'], ['22:30', '07:00'], ['07:00', '14:30'])).toBe(
    '14:00 to 14:30 next day',
  );
  expect(duty(['07:00', '11:00'], ['17:00', '21:00'])).toBe('07:00 to 21:00');
  expect(duty(['08:00', '08:00'])).toBe('08:00 to 08:00 next day');
  expect(duty(['08:00', '08:00'], ['08:00', '09:00'], ['09:00', '08:30'])).toBe(
    '08:00 to 08:30 2 days later',
  );
});

test('how long until a shift', () => {
  expect(calendar.startsIn(57 * 60, 3)).toBe('Starts in 3 days');
  expect(calendar.startsIn(33 * 60, 2)).toBe('Starts in 2 days');
  expect(calendar.startsIn(25 * 60, 1)).toBe('Starts in 25 hours');
  expect(calendar.startsIn(9 * 60 + 30, 1)).toBe('Starts in 9 hours 30 minutes');
});

test('dates and times read the way people say them', () => {
  expect(dates.day('2027-05-04')).toBe('Tuesday 4 May');
  expect(dates.shortDay('2027-05-04')).toBe('Tue 4 May');
  expect(dates.month('2027-05')).toBe('May 2027');
  expect(dates.week('2027-05-03', '2027-05-09')).toBe('3 to 9 May 2027');
  expect(dates.week('2027-12-27', '2028-01-02')).toBe('27 Dec to 2 Jan 2028');
  expect(['21:00', '07:30', '00:00', '12:00', '00:15', '12:30'].map(dates.spokenTime)).toEqual([
    ...['9pm', '7.30am', 'midnight', 'midday', '12.15am', '12.30pm'],
  ]);
  expect([1, 60, 200, 1441, 5000].map(dates.countdown)).toEqual([
    ...['1 minute', '1 hour', '3 hours 20 minutes', '24 hours 1 minute', '3 days'],
  ]);
});
