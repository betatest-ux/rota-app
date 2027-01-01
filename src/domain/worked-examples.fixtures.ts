// PLAN.md section 6.5. The unit tests and the phone checks both run these.
import { countHours } from './hours/count';
import { irregularAccrual } from './leave/entitlement';
import { regeneratePattern } from './patterns/regenerate';
import { averageWeeklyMinutes } from './patterns/pattern';
import { grossPay } from './pay/gross';
import { minimumWageCheck } from './pay/minimum-wage';
import { dailyRest } from './rest/rest';
import type { Duty } from './shifts/duty';
import { londonMinutes } from './time/london';

const pounds = (value: number) => Math.round(value * 10_000);
const sleepInDuty: Duty = {
  id: 'duty',
  jobId: 'home',
  date: '2026-05-04',
  segments: [
    { kind: 'work', start: '14:00', end: '22:30' },
    { kind: 'sleep_in', start: '22:30', end: '07:00', activeMinutes: 45 },
    { kind: 'work', start: '07:00', end: '14:30' },
  ],
};
const shift = (date: string, start: string, end: string): Duty => ({
  id: `${date} ${start}`,
  jobId: 'home',
  date,
  segments: [{ kind: 'work', start, end }],
});
const basic = (amount: number) => [{ amount: pounds(amount), effectiveFrom: '2024-01-01' }];

export const workedExamples: { name: string; actual: () => unknown; expected: unknown }[] = [
  {
    name: '1. Late, sleep-in and early: three separate hour counts',
    actual: () => countHours(sleepInDuty),
    expected: { workingMinutes: 24 * 60 + 30, minimumWageMinutes: 16 * 60 + 45, paidMinutes: 1005 },
  },
  {
    name: '2. The same duty at £13.00 with a £60 sleep-in payment',
    actual: () =>
      grossPay({
        duties: [sleepInDuty],
        period: { start: '2026-05-01', end: '2026-05-31' },
        terms: {
          baseRates: basic(13),
          flatPayments: [{ id: 'sleep-in', per: 'sleep_in', amount: pounds(60) }],
        },
      }).total,
    expected: pounds(277.75),
  },
  {
    name: '3. A night when the clocks go forward',
    actual: () => londonMinutes('2027-03-27', '21:00', '07:00'),
    expected: 9 * 60,
  },
  {
    name: '4. A night when the clocks go back',
    actual: () => londonMinutes('2027-10-30', '21:00', '07:00'),
    expected: 11 * 60,
  },
  {
    name: '5. A late then an early leaves 9 hours, 2 short of 11',
    actual: () =>
      dailyRest([shift('2026-05-04', '14:00', '22:00'), shift('2026-05-05', '07:00', '15:00')], {
        nation: 'england',
        young: false,
      }).map(({ restMinutes, shortMinutes }) => ({ restMinutes, shortMinutes })),
    expected: [{ restMinutes: 540, shortMinutes: 120 }],
  },
  {
    name: '6. Irregular hours: 130 hours builds up 16 hours of holiday',
    actual: () =>
      irregularAccrual({
        workedMinutes: 130 * 60,
        nation: 'england',
        leaveYearStart: '2026-04-01',
      }),
    expected: { calculated: true, minutes: 960, exactMinutes: 941.46 },
  },
  {
    name: '7. 160 hours and £2,000 is £33.60 under the minimum wage',
    actual: () =>
      minimumWageCheck({
        nation: 'england',
        periodStart: '2026-05-01',
        minutes: 160 * 60,
        countedPay: pounds(2000),
      }),
    expected: {
      checked: true,
      requiredRate: pounds(12.71),
      averageRate: pounds(12.5),
      shortfall: pounds(33.6),
    },
  },
  {
    name: '8. The rate is the one on the first day of the pay period',
    actual: () => {
      const result = minimumWageCheck({
        nation: 'england',
        periodStart: '2027-03-22',
        minutes: 60,
        countedPay: pounds(13),
      });
      return result.checked && result.requiredRate;
    },
    expected: pounds(12.71),
  },
  {
    name: '9. Extra pay on Sundays does not lift a low basic rate',
    actual: () => {
      const duties = [shift('2026-05-02', '08:00', '18:00'), shift('2026-05-03', '08:00', '18:00')];
      const pay = grossPay({
        duties,
        period: { start: '2026-05-01', end: '2026-05-31' },
        terms: {
          baseRates: basic(12),
          enhancements: [{ id: 'sunday', extra: { type: 'amount', amount: pounds(6) }, days: [6] }],
        },
      });
      const check = minimumWageCheck({
        nation: 'england',
        periodStart: '2026-05-01',
        minutes: pay.minimumWageMinutes,
        countedPay: pay.minimumWagePay,
      });
      return { total: pay.total, average: check.checked && check.averageRate };
    },
    expected: { total: pounds(300), average: pounds(12) },
  },
  {
    name: '10. Four on, four off, 12 hours with an hour unpaid',
    actual: () => averageWeeklyMinutes({ workDays: 4, cycleDays: 8, minutesPerShift: 11 * 60 }),
    expected: 38.5 * 60,
  },
  {
    name: '11. Changing a pattern from 1 June leaves every earlier shift alone',
    actual: () => {
      const existing = ['2026-05-30', '2026-05-31', '2026-06-01', '2026-06-02'].map((date) => ({
        id: `old:${date}`,
        patternId: 'p',
        date,
        template: 'early',
        locked: false,
      }));
      const { remove, add, replace } = regeneratePattern({
        pattern: { id: 'p', cycle: ['late'], anchor: '2026-06-01' },
        existing,
        changeFrom: '2026-06-01',
        today: '2026-05-10',
        until: '2026-06-02',
      });
      return { replaced: replace.map(({ row }) => row.date), others: remove.length + add.length };
    },
    expected: {
      replaced: ['2026-06-01', '2026-06-02'],
      others: 0,
    },
  },
];

const sorted = (value: unknown): unknown =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)))
    : value;

/** For the phone, where there is no test runner. Names the examples that give a wrong answer. */
export const wrongExamples = (examples = workedExamples) =>
  examples
    .filter((e) => JSON.stringify(sorted(e.actual())) !== JSON.stringify(sorted(e.expected)))
    .map((e) => e.name);
