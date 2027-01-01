import { type Payslip, comparePayslip } from './compare';

const estimate = { total: 2_000_000, paidMinutes: 960 };
const slip = (more: Partial<Payslip> = {}): Payslip => ({
  ...{ minutes: 960, gross: 2_000_000, deductions: [], net: null, ...more },
});
const compare = (more?: Partial<Payslip>) => comparePayslip(slip(more), estimate);

it('matches to the penny', () => {
  expect(compare()).toEqual({
    ...{ gross: 0, minutes: 0, result: 'same', takeHome: 2_000_000, addsUp: null },
  });
});
it.each([
  ['5p over', 500, 'rounding'],
  ['5p under', -500, 'rounding'],
  ['6p under', -600, 'less'],
  ['6p over', 600, 'more'],
])('%s', (_name, difference, result) => {
  expect(compare({ gross: 2_000_000 + difference })).toMatchObject({ gross: difference, result });
});
it('compares hours, if the payslip shows them', () => {
  expect(compare({ minutes: 900 }).minutes).toBe(-60);
  expect(compare({ minutes: null }).minutes).toBeNull();
});
it('checks that the payslip adds up', () => {
  const deductions = [
    { name: 'Tax', amount: 200_000 },
    { name: 'Pension', amount: 100_000 },
  ];
  expect(compare({ deductions, net: 1_700_000 })).toMatchObject({
    ...{ takeHome: 1_700_000, addsUp: true },
  });
  expect(compare({ deductions, net: 1_699_900 }).addsUp).toBe(false);
});
