import * as fc from 'fast-check';

import { timeCases } from './london.fixtures';
import { londonMinutes } from './london';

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
