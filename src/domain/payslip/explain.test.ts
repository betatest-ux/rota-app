import { type Suspect, explainDifference } from './explain';

const suspect = (id: string, gross: number, minutes: number): Suspect => ({
  ...{ id, gross, minutes, reason: 'shift_missing' },
});
const early = suspect('early', -900_000, -450);
const late = suspect('late', -900_000, -480);
const sleepIn = suspect('sleep-in', -600_000, 0);
const all = [early, late, sleepIn];

it('finds every slip that would account for the whole difference', () => {
  expect(explainDifference(all, { gross: -900_000, minutes: null })).toEqual([early, late]);
  expect(explainDifference(all, { gross: -600_000, minutes: null })).toEqual([sleepIn]);
});
it('allows for rounding, and no more', () => {
  expect(explainDifference(all, { gross: -600_500, minutes: null })).toEqual([sleepIn]);
  expect(explainDifference(all, { gross: -600_600, minutes: null })).toEqual([]);
});
it('uses the hours to choose between them', () => {
  expect(explainDifference(all, { gross: -900_000, minutes: -479 })).toEqual([late]);
  // Hours that fit nothing may be shown another way on the payslip, so they do not rule it out.
  expect(explainDifference(all, { gross: -900_000, minutes: 0 })).toEqual([early, late]);
});
it('does not guess at a mix, explain nothing, or take the wrong direction', () => {
  expect(explainDifference(all, { gross: -1_500_000, minutes: null })).toEqual([]);
  expect(explainDifference(all, { gross: 900_000, minutes: null })).toEqual([]);
  expect(explainDifference([suspect('free', 0, 0)], { gross: 300, minutes: 0 })).toEqual([]);
  expect(explainDifference([suspect('free', 0, 0)], { gross: 500, minutes: 0 })).toEqual([]);
});
