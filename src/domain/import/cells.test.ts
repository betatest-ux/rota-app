import { readCell, tidyCode } from './cells';

const times = (start: string, end: string, more: object = {}) => ({
  ...{ kind: 'times', ranges: [{ start, end }], code: null, check: false },
  ...more,
});

test.each([
  ['07:30-15:00', times('07:30', '15:00')],
  ['07:30 – 15:00', times('07:30', '15:00')],
  ['0730-1500', times('07:30', '15:00')],
  ['07.30 to 15.00', times('07:30', '15:00')],
  ['7am-3pm', times('07:00', '15:00')],
  ['9 pm until 7.30 am', times('21:00', '07:30')],
  ['12am-8am', times('00:00', '08:00')],
  ['21:00 07:00', times('21:00', '07:00')],
  ['E 07:30-15:00', times('07:30', '15:00', { code: 'E' })],
  ['07:30-15:00 Early', times('07:30', '15:00', { code: 'EARLY' })],
  // The afternoon is a guess, so it is marked to be checked.
  ['7.30-3.00', times('07:30', '15:00', { check: true })],
  ['9.00-5.00', times('09:00', '17:00', { check: true })],
  ['', { kind: 'blank' }],
  ['  ', { kind: 'blank' }],
  ['OFF', { kind: 'off' }],
  ['Day off', { kind: 'off' }],
  ['-', { kind: 'off' }],
  ['R/D', { kind: 'off' }],
  ['LD', { kind: 'code', code: 'LD' }],
  ['Sl', { kind: 'code', code: 'SI' }],
  ['Long  day', { kind: 'code', code: 'LONG DAY' }],
  // Only numbers, so it could mean anything.
  ['7-3', { kind: 'code', code: '7-3' }],
  ['37.5', { kind: 'code', code: '37.5' }],
  ['25:00-26:00', { kind: 'code', code: '25:00-26:00' }],
])('reads %p', (text, expected) => expect(readCell(text)).toEqual(expected));

test('reads a shift in two parts', () => {
  expect(readCell('07:00-11:00 / 16:00-20:00')).toMatchObject({
    ranges: [
      { start: '07:00', end: '11:00' },
      { start: '16:00', end: '20:00' },
    ],
  });
});

test('tidies codes without changing their meaning', () => {
  expect(['Sl', 'S|', 'sl', 'AL', 'E1', '"LD,', '(N)', 'l'].map(tidyCode)).toEqual([
    ...['SI', 'SI', 'SL', 'AL', 'E1', 'LD', 'N', 'L'],
  ]);
});
