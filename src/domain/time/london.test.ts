import * as fc from 'fast-check';
import { Temporal } from 'temporal-polyfill';

import { timeCases } from './london.fixtures';
import { TIME_ZONE, londonMinutes, toMinute, wallClock } from './london';

test.each(timeCases)('$name', ({ date, start, end, minutes }) => {
  expect(londonMinutes(date, start, end)).toBe(minutes);
});

test('on any date, a 9pm to 7am night is 9, 10 or 11 hours', () => {
  const dates = fc.date({
    min: new Date('2020-01-01'),
    max: new Date('2037-12-31'),
    noInvalidDate: true,
  });
  fc.assert(
    fc.property(dates, (date) => {
      const minutes = londonMinutes(date.toISOString().slice(0, 10), '21:00', '07:00');
      expect([540, 600, 660]).toContain(minutes);
    }),
  );
});

describe('the quick way for ordinary days', () => {
  /** Around every clock change, and the turn of the year, minute by minute would be too slow. */
  const at = fc.oneof(
    fc.integer({ min: Date.UTC(2020, 0) / 60_000, max: Date.UTC(2035, 0) / 60_000 }),
    fc
      .tuple(
        fc.constantFrom('2026-10-25', '2027-03-28', '2027-10-31', '2028-03-26', '2027-12-31'),
        fc.integer({ min: -3000, max: 3000 }),
      )
      .map(([date, minutes]) => Date.parse(date) / 60_000 + minutes),
  );
  it('always gives the same answer as the date library', () => {
    fc.assert(
      fc.property(at, (minute) => {
        const zoned = Temporal.Instant.fromEpochMilliseconds(minute * 60_000).toZonedDateTimeISO(
          TIME_ZONE,
        );
        const { date, time } = wallClock(minute);
        expect(date).toBe(zoned.toPlainDate().toString());
        expect(time).toBe(zoned.toPlainTime().toString({ smallestUnit: 'minute' }));
        const local = Temporal.PlainDateTime.from(`${date}T${time}`);
        for (const hour of ['earlier', 'later'] as const) {
          const disambiguation = hour === 'earlier' ? 'compatible' : 'later';
          expect(toMinute(date, time, hour)).toBe(
            local.toZonedDateTime(TIME_ZONE, { disambiguation }).epochMilliseconds / 60_000,
          );
        }
      }),
      { numRuns: 2000 },
    );
  });
  it.each(['24:00', '7:00', '07:60', ''])('refuses %s', (time) =>
    expect(() => toMinute('2027-05-04', time)).toThrow(RangeError),
  );
  it('refuses a date that does not exist, every time', () => {
    expect(() => toMinute('2027-02-30', '07:00')).toThrow(RangeError);
    expect(() => toMinute('2027-02-30', '07:00')).toThrow(RangeError);
  });
});
