import { paydayFor } from './paydays';

const period = (start: string) => ({ start, end: start });

it('keeps the same gap for weekly pay', () => {
  const payday = { date: '2027-01-15', periodStart: '2027-01-04' };
  expect(paydayFor(payday, period('2027-01-11'), false)).toBe('2027-01-22');
  expect(paydayFor(payday, period('2026-12-28'), false)).toBe('2027-01-08');
});
it('keeps the same day of the month for monthly pay', () => {
  const before = { date: '2027-01-28', periodStart: '2027-01-01' };
  expect(paydayFor(before, period('2027-02-01'), true)).toBe('2027-02-28');
  expect(paydayFor(before, period('2026-12-01'), true)).toBe('2026-12-28');
  const nextMonth = { date: '2027-02-10', periodStart: '2027-01-16' };
  expect(paydayFor(nextMonth, period('2027-12-16'), true)).toBe('2028-01-10');
});
it('keeps the last day of the month as the last day', () => {
  const last = { date: '2027-02-28', periodStart: '2027-02-01' };
  expect(paydayFor(last, period('2027-03-01'), true)).toBe('2027-03-31');
  const thirtieth = { date: '2027-01-30', periodStart: '2027-01-01' };
  expect(paydayFor(thirtieth, period('2027-02-01'), true)).toBe('2027-02-28');
  expect(paydayFor(thirtieth, period('2027-03-01'), true)).toBe('2027-03-30');
});
