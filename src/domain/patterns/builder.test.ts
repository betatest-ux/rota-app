import { dayOfCycle, templates } from './pattern';
import {
  type Build,
  build,
  move,
  position,
  resize,
  setFrom,
  countInWeeks,
  weekly,
} from './builder';

const WEDNESDAY = '2027-03-10';
const MONDAY = '2027-03-08';
const days = (cycle: Build['cycle']): Build => ({
  ...{ cycle, weeks: false, from: WEDNESDAY, anchor: WEDNESDAY },
});

test('a template starts on the chosen day, or that week’s Monday if it counts in weeks', () => {
  expect(build('twoOnTwoOff', 'x', WEDNESDAY)).toEqual(days(['x', 'x', null, null]));
  const rolling = build('rollingTwoWeeks', 'x', WEDNESDAY);
  expect(rolling).toMatchObject({ weeks: true, anchor: MONDAY });
  expect(rolling.cycle).toHaveLength(14);
  expect(position(rolling)).toEqual({ at: 0, of: 2 });
  // Every template says which it is.
  expect(Object.keys(weekly)).toEqual(Object.keys(templates));
});

test('moves which day, or which week, of the pattern the first day is', () => {
  const two = days(['x', 'x', null, null]);
  expect(position(two)).toEqual({ at: 0, of: 4 });
  const third = move(two, 2);
  expect(position(third)).toEqual({ at: 2, of: 4 });
  expect(dayOfCycle({ id: '', ...third }, WEDNESDAY)).toBe(2);
  expect(position(move(two, -1))).toEqual({ at: 3, of: 4 });
  const weeks = build('rollingFourWeeks', 'x', WEDNESDAY);
  const second = move(weeks, 1);
  expect(position(second)).toEqual({ at: 1, of: 4 });
  // Still a Monday, so the days of the week stay where they were drawn.
  expect(dayOfCycle({ id: '', ...second }, MONDAY)).toBe(7);
});

test('a new first day keeps the place in the pattern', () => {
  const third = setFrom(move(days(['x', 'x', null, null]), 2), '2027-04-01');
  expect(position(third)).toEqual({ at: 2, of: 4 });
  const second = setFrom(move(build('rollingFourWeeks', 'x', WEDNESDAY), 1), '2027-04-01');
  expect(position(second)).toEqual({ at: 1, of: 4 });
  expect(dayOfCycle({ id: '', ...second }, '2027-03-29')).toBe(7);
});

test('grows and shrinks by a day or a week, and never to nothing or past a year', () => {
  expect(resize(days(['x']), 1).cycle).toEqual(['x', null]);
  expect(resize(days(['x', null]), -1).cycle).toEqual(['x']);
  expect(resize(days(['x']), -1).cycle).toEqual(['x']);
  const week = build('rollingTwoWeeks', 'x', WEDNESDAY);
  expect(resize(week, 1).cycle).toHaveLength(21);
  expect(resize(resize(week, -1), -1).cycle).toHaveLength(7);
  const longest = days(Array<null>(366).fill(null));
  expect(resize(longest, 1).cycle).toHaveLength(366);
  // Cutting days off the end must not leave you on a day that is gone.
  expect(position(resize(move(days(['x', 'x', null]), 2), -1)).at).toBeLessThan(2);
});

test('switching to weeks fills up the last week, and starts on a Monday', () => {
  const weeks = countInWeeks(days(['x', 'x', null, null, 'x', 'x', null, null]), true);
  expect(weeks.cycle).toHaveLength(14);
  expect(weeks).toMatchObject({ weeks: true, anchor: MONDAY });
  const back = countInWeeks(weeks, false);
  expect(back).toEqual({ ...weeks, weeks: false });
});
