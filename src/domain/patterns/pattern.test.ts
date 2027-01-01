import * as fc from 'fast-check';

import { addDays } from '../time/periods';
import {
  anchorFor,
  averageWeeklyMinutes,
  dayOfCycle,
  patternDays,
  templates,
  type Pattern,
} from './pattern';
import { regeneratePattern, type PatternRow } from './regenerate';

const fourOnFour: Pattern = {
  id: 'p',
  cycle: ['day', 'day', 'day', 'day', null, null, null, null],
  anchor: '2026-06-01',
};

test('a pattern repeats in both directions from its first day', () => {
  expect(dayOfCycle(fourOnFour, '2026-06-01')).toBe(0);
  expect(dayOfCycle(fourOnFour, '2026-06-09')).toBe(0);
  expect(dayOfCycle(fourOnFour, '2026-05-31')).toBe(7);
  expect(patternDays(fourOnFour, '2026-06-03', '2026-06-10').map((d) => d.date)).toEqual([
    '2026-06-03',
    '2026-06-04',
    '2026-06-09',
    '2026-06-10',
  ]);
});
test('“which day are you on?” finds the start', () => {
  const anchor = anchorFor('2026-06-15', 2, 8);
  expect(dayOfCycle({ ...fourOnFour, anchor }, '2026-06-15')).toBe(2);
  expect(() => anchorFor('2026-06-15', 8, 8)).toThrow(RangeError);
});
test('an empty pattern is refused', () => {
  expect(() => dayOfCycle({ ...fourOnFour, cycle: [] }, '2026-06-01')).toThrow(RangeError);
  expect(() => averageWeeklyMinutes({ workDays: 1, cycleDays: 0, minutesPerShift: 60 })).toThrow(
    RangeError,
  );
});

test.each([
  ['twoOnTwoOff', 4, 2],
  ['fourOnFourOff', 8, 4],
  ['twoTwoThree', 14, 7],
  ['alternateWeekends', 14, 2],
  ['rollingTwoWeeks', 14, 0],
  ['rollingThreeWeeks', 21, 0],
  ['rollingFourWeeks', 28, 0],
  ['oneDutyThreeOff', 4, 1],
] as const)('template %s has %i days with %i worked', (name, length, worked) => {
  const cycle = templates[name]('x');
  expect(cycle).toHaveLength(length);
  expect(cycle.filter(Boolean)).toHaveLength(worked);
});
test('2-2-3 gives every other weekend off', () => {
  const cycle = templates.twoTwoThree('x');
  expect(cycle.slice(4, 7)).toEqual(['x', 'x', 'x']);
  expect(cycle.slice(11, 14)).toEqual([null, null, null]);
});

const base = {
  pattern: fourOnFour,
  today: '2026-06-01',
  changeFrom: '2026-06-01',
  until: '2026-08-01',
};
const apply = (rows: PatternRow[], change: ReturnType<typeof regeneratePattern>) =>
  [
    ...rows
      .filter((row) => !change.remove.includes(row))
      .map((row) => {
        const swap = change.replace.find((each) => each.row === row);
        return swap ? { ...row, template: swap.template } : row;
      }),
    ...change.add.map((day) => ({ ...day, id: `p:${day.date}`, patternId: 'p', locked: false })),
  ].sort((a, b) => a.date.localeCompare(b.date));

test('a change dated in the past still leaves past shifts alone', () => {
  const past: PatternRow = {
    id: 'x',
    patternId: 'p',
    date: '2026-05-31',
    template: 'late',
    locked: false,
  };
  const { remove, add } = regeneratePattern({
    ...base,
    changeFrom: '2026-05-01',
    existing: [past],
  });
  expect(remove).toEqual([]);
  expect(add[0]?.date).toBe('2026-06-01');
});
test('edited shifts, other patterns and shifts that already match are left alone', () => {
  const edited: PatternRow = {
    id: 'e',
    patternId: 'p',
    date: '2026-06-02',
    template: 'late',
    locked: true,
  };
  const other: PatternRow = {
    id: 'o',
    patternId: 'q',
    date: '2026-06-05',
    template: 'late',
    locked: false,
  };
  const same: PatternRow = {
    id: 's',
    patternId: 'p',
    date: '2026-06-01',
    template: 'day',
    locked: false,
  };
  const { remove, add, replace, kept } = regeneratePattern({
    ...base,
    existing: [edited, other, same],
  });
  expect([remove, replace]).toEqual([[], []]);
  expect(kept).toEqual([edited]);
  expect(add.map((r) => r.date).slice(0, 3)).toEqual(['2026-06-03', '2026-06-04', '2026-06-09']);
});

test('a day that is still worked keeps its row, and a shift in the way is left alone', () => {
  const late = { id: 'l', patternId: 'p', date: '2026-06-01', template: 'late', locked: false };
  const off = { ...late, id: 'f', date: '2026-06-06' };
  const change = regeneratePattern({
    ...base,
    existing: [late, off],
    isTaken: (date) => date === '2026-06-02',
  });
  expect(change.replace).toEqual([{ row: late, template: 'day' }]);
  expect(change.remove).toEqual([off]);
  expect(change.taken).toEqual(['2026-06-02']);
  expect(change.add[0]).toEqual({ date: '2026-06-03', template: 'day' });
});
test('an empty cycle ends the pattern', () => {
  const row = { id: 'l', patternId: 'p', date: '2026-06-01', template: 'day', locked: false };
  const ended = { ...fourOnFour, cycle: [] };
  const change = regeneratePattern({ ...base, pattern: ended, existing: [row] });
  expect(change).toMatchObject({ remove: [row], add: [] });
});

test('for any change: the past is untouched, edits are kept, and doing it twice changes nothing', () => {
  const row = fc.record({
    offset: fc.integer({ min: -60, max: 60 }),
    template: fc.constantFrom('day', 'late'),
    locked: fc.boolean(),
  });
  const cycle = fc.array(fc.constantFrom('day', 'late', null), { minLength: 1, maxLength: 28 });
  fc.assert(
    fc.property(
      fc.uniqueArray(row, { selector: (r) => r.offset, maxLength: 40 }),
      cycle,
      fc.integer({ min: -60, max: 60 }),
      (rows, days, from) => {
        const existing = rows.map((r): PatternRow => ({
          id: `r${r.offset}`,
          patternId: 'p',
          date: addDays('2026-06-01', r.offset),
          template: r.template,
          locked: r.locked,
        }));
        const args = {
          ...base,
          pattern: { ...fourOnFour, cycle: days },
          changeFrom: addDays('2026-06-01', from),
        };
        const once = apply(existing, regeneratePattern({ ...args, existing }));
        const kept = (list: PatternRow[]) =>
          list.filter((r) => r.date < '2026-06-01' || r.date < args.changeFrom || r.locked);
        expect(kept(once)).toEqual(
          kept([...existing].sort((a, b) => a.date.localeCompare(b.date))),
        );
        expect(regeneratePattern({ ...args, existing: once })).toEqual({
          ...{ remove: [], add: [], replace: [], taken: [] },
          kept: expect.any(Array),
        });
        expect(new Set(once.map((r) => r.date)).size).toBe(once.length);
      },
    ),
  );
});

test.each([-1, 1.5])('day %s of a cycle is refused', (day) => {
  expect(() => anchorFor('2026-06-15', day, 8)).toThrow(RangeError);
});
test('the first day of a cycle is day 0', () => {
  expect(anchorFor('2026-06-15', 0, 8)).toBe('2026-06-15');
});
