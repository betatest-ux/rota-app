import * as fc from 'fast-check';

import { addDays, periodContaining, weekday, type PeriodRule } from './periods';

test('weeks run from the day given', () => {
  expect(weekday('2026-05-04')).toBe(0);
  expect(periodContaining({ every: 'week', from: '2026-05-04' }, '2026-05-10')).toEqual({
    start: '2026-05-04',
    end: '2026-05-10',
  });
  expect(periodContaining({ every: 'week', from: '2026-05-04' }, '2026-05-03')).toEqual({
    start: '2026-04-27',
    end: '2026-05-03',
  });
});
test('fortnights and four weeks count from the first period', () => {
  expect(periodContaining({ every: 'fortnight', from: '2026-05-04' }, '2026-05-20')).toEqual({
    start: '2026-05-18',
    end: '2026-05-31',
  });
  expect(periodContaining({ every: 'four_weeks', from: '2026-05-04' }, '2026-05-31').end).toBe(
    '2026-05-31',
  );
});
test('months can start on any day', () => {
  expect(periodContaining({ every: 'month', startDay: 22 }, '2027-04-21')).toEqual({
    start: '2027-03-22',
    end: '2027-04-21',
  });
  expect(periodContaining({ every: 'month', startDay: 22 }, '2027-04-22').start).toBe('2027-04-22');
  expect(periodContaining({ every: 'month', startDay: 31 }, '2027-02-28')).toEqual({
    start: '2027-02-28',
    end: '2027-03-30',
  });
});
test('years start on a day of the user’s choice', () => {
  expect(periodContaining({ every: 'year', startMonth: 4, startDay: 6 }, '2027-04-05')).toEqual({
    start: '2026-04-06',
    end: '2027-04-05',
  });
  expect(periodContaining({ every: 'year', startMonth: 1, startDay: 1 }, '2027-04-05').end).toBe(
    '2027-12-31',
  );
});
test.each([0, 32, 1.5])('start day %s is refused', (startDay) => {
  expect(() => periodContaining({ every: 'month', startDay }, '2027-01-01')).toThrow(RangeError);
});

test('periods never overlap or leave a gap', () => {
  const rule = fc.oneof(
    fc
      .constantFrom('week', 'fortnight', 'four_weeks')
      .map((every) => ({ every, from: '2026-01-05' }) as PeriodRule),
    fc.integer({ min: 1, max: 31 }).map((startDay): PeriodRule => ({ every: 'month', startDay })),
    fc
      .record({
        startMonth: fc.integer({ min: 1, max: 12 }),
        startDay: fc.integer({ min: 1, max: 31 }),
      })
      .map((r): PeriodRule => ({ every: 'year', ...r })),
  );
  fc.assert(
    fc.property(rule, fc.integer({ min: 0, max: 4000 }), (r, offset) => {
      const date = addDays('2024-01-01', offset);
      const { start, end } = periodContaining(r, date);
      expect(start <= date && date <= end).toBe(true);
      expect(periodContaining(r, end)).toEqual({ start, end });
      expect(periodContaining(r, addDays(end, 1)).start).toBe(addDays(end, 1));
    }),
  );
});
