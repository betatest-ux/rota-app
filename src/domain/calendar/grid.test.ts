import * as fc from 'fast-check';
import { Temporal } from 'temporal-polyfill';

import { dateOf, dayNumber, monthGrid, monthNumber, monthOf, weekStart, weekdayOf } from './grid';

test('agrees with the date library on every day, in both directions', () => {
  fc.assert(
    fc.property(fc.integer({ min: -30_000, max: 60_000 }), fc.nat(6), (day, first) => {
      const real = Temporal.PlainDate.from('1970-01-01').add({ days: day });
      expect(dateOf(day)).toBe(real.toString());
      expect(dayNumber(real.toString())).toBe(day);
      expect(weekdayOf(day)).toBe(real.dayOfWeek - 1);
      const start = weekStart(day, first);
      expect(weekdayOf(start)).toBe(first);
      expect(day - start).toBeGreaterThanOrEqual(0);
      expect(day - start).toBeLessThan(7);
    }),
  );
});

test('a month is six whole weeks that include all of it', () => {
  const january = monthGrid(monthNumber('2027-01-15'), 0);
  expect(january).toHaveLength(42);
  expect(january[0]).toBe('2026-12-28');
  expect(january).toContain('2027-01-31');
  expect(monthGrid(monthNumber('2027-01-15'), 6)[0]).toBe('2026-12-27');
  expect(monthOf(monthNumber('2027-12-01') + 1)).toBe('2028-01');
});
