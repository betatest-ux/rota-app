import * as fc from 'fast-check';

import { contrast, fromHsv, inkOn, isColour, toHsv } from './colour';

const colour = fc
  .integer({ min: 0, max: 0xffffff })
  .map((n) => `#${n.toString(16).padStart(6, '0')}`);

test('the writing can be read on every colour anyone can choose', () => {
  fc.assert(
    fc.property(colour, (hex) => expect(contrast(inkOn(hex), hex)).toBeGreaterThanOrEqual(4.5)),
    { numRuns: 2000 },
  );
});

test('the colour sliders go there and back', () => {
  fc.assert(
    fc.property(colour, (hex) => {
      expect(fromHsv(toHsv(hex))).toBe(hex);
      expect(isColour(hex)).toBe(true);
    }),
    { numRuns: 2000 },
  );
  expect(isColour('red')).toBe(false);
});
