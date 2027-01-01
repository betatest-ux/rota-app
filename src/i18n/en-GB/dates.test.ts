import * as dates from './dates';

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
