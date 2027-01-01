import * as fc from 'fast-check';

import { hoursToType, parseHours, parsePounds, poundsToType } from './money';

it.each([
  ['12.71', 127_100],
  ['£1,234.5', 12_345_000],
  ['12', 120_000],
  ['12.', 120_000],
  ['0', 0],
  ['12.715', null],
  ['-5', null],
  ['', null],
  ['twelve', null],
  ['1.2.3', null],
  ['99999999', null],
])('reads %s as money', (text, amount) => expect(parsePounds(text)).toBe(amount));
it('allows four places for a rate', () => {
  expect(parsePounds('12.5525', 4)).toBe(125_525);
  expect(parsePounds('12.55255', 4)).toBeNull();
});
it('shows an amount in a way it can read back', () => {
  expect(poundsToType(127_100)).toBe('12.71');
  expect(poundsToType(125_525)).toBe('12.5525');
  fc.assert(
    fc.property(fc.integer({ min: 0, max: 50_000_000 }), (amount) => {
      expect(parsePounds(poundsToType(amount), 4)).toBe(amount);
    }),
  );
});
it.each([
  ['37.5', 2250],
  ['37,5', 2250],
  ['37:30', 2250],
  ['0', 0],
  ['168', 10_080],
  ['168.1', null],
  ['', null],
  ['-1', null],
  ['37:75', null],
])('reads %s as hours', (text, minutes) => expect(parseHours(text, 168)).toBe(minutes));
it('shows hours the short way', () => expect(hoursToType(2250)).toBe('37.5'));
