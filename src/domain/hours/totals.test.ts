import type { Duty, SegmentInput } from '../shifts/duty';
import { type CountedShift, contractedMinutes, sumOf, totalHours } from './totals';

const duty = (segments: SegmentInput[]): Duty => ({
  ...{ id: 'a', jobId: 'j', date: '2027-05-04', segments },
});
const day = duty([{ kind: 'work', start: '07:00', end: '14:30', unpaidBreakMinutes: 30 }]);
const sleepIn = duty([{ kind: 'sleep_in', start: '22:00', end: '07:00' }]);
const shift = (planned: Duty, more: Partial<CountedShift> = {}): CountedShift => ({
  ...{ planned, actual: planned, state: 'done', ...more },
});

it('keeps the three hour counts apart', () => {
  const totals = totalHours([shift(day), shift(sleepIn), shift(day, { state: 'to_come' })]);
  expect(totals).toMatchObject({
    done: { workingMinutes: 960, minimumWageMinutes: 420, paidMinutes: 420 },
    toCome: { workingMinutes: 420, minimumWageMinutes: 420, paidMinutes: 420 },
    ...{ shifts: 3, sleepIns: 1, changed: { shifts: 0, paidMinutes: 0 } },
  });
  expect(sumOf(totals.done, totals.toCome).paidMinutes).toBe(840);
});
it('follows how the job pays for sleep-ins', () => {
  const options = { hourly: { sleep_in: 'all' } } as const;
  expect(totalHours([shift(sleepIn, { options })]).done.paidMinutes).toBe(540);
});
it('counts leave and sickness apart from work', () => {
  const totals = totalHours([shift(day, { state: 'leave' }), shift(day, { state: 'sick' })]);
  expect(totals).toMatchObject({ leave: { paidMinutes: 420 }, sick: { paidMinutes: 420 } });
  expect(totals).toMatchObject({ shifts: 0, done: { workingMinutes: 0 } });
});
it('says how far work went from the plan', () => {
  const actual = duty([{ ...day.segments[0]!, end: '15:15' }]);
  const totals = totalHours([shift(day, { actual }), shift(day)]);
  expect(totals.changed).toEqual({ shifts: 1, paidMinutes: 45 });
  expect(totals.done.paidMinutes).toBe(885);
});

describe('contracted hours', () => {
  const week = { start: '2027-05-03', end: '2027-05-09' };
  const job = { weeklyMinutes: 2250, startDate: null, endDate: null };
  it.each([
    ['a week', job, week, 2250],
    ['a 31-day month', job, { start: '2027-05-01', end: '2027-05-31' }, 9964],
    ['a job that starts on the Friday', { ...job, startDate: '2027-05-07' }, week, 964],
    ['a job that ended on the Monday', { ...job, endDate: '2027-05-03' }, week, 321],
    ['a job that has not started', { ...job, startDate: '2027-06-01' }, week, 0],
    ['a job that ended long ago', { ...job, endDate: '2026-06-01' }, week, 0],
    ['no contracted hours', { ...job, weeklyMinutes: null }, week, null],
  ])('%s', (_name, from, period, minutes) => expect(contractedMinutes(from, period)).toBe(minutes));
});
