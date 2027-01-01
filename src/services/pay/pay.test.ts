import { type NewRow, type Store, createStore } from '@/db/store';

import { openTestCalendar } from '../../../tests/support/node-sqlite';
import {
  type PayEstimate,
  explainPayslip,
  payslipsIn,
  readPay,
  readPayslip,
  removePayslip,
  savePayRule,
  savePayslip,
} from './pay';

const pounds = (value: number) => Math.round(value * 10_000);
const january = { start: '2027-01-01', end: '2027-01-31' };
const noon = (date: string) => Date.parse(`${date}T12:00:00Z`) / 60_000;
const rule = (id: string, part: Partial<NewRow<'pay_rule'>>): NewRow<'pay_rule'> => ({
  ...{ id, jobId: 'oak', kind: 'base', effectiveFrom: '2026-04-01', priority: 0 },
  ...{ segmentKinds: [], days: [], bankHolidays: false, wholeShift: false, ...part },
});
const times = [{ kind: 'work' as const, start: '08:00', end: '16:00' }];

let store: Store;
const shift = (date: string, part: Partial<NewRow<'shift'>> = {}) =>
  store.change('shift', () =>
    store.save('shift', {
      ...{ id: date, jobId: 'oak', date, status: 'planned', segments: times },
      ...{ origin: 'manual', userEdited: false, ...part },
    }),
  );
const job = () => store.get('job', 'oak')!;
const read = (now = noon('2027-02-01'), period = january) =>
  readPay(store, { job: job(), period, now });
const estimate = () => read() as PayEstimate;
const explain = (gross: number, minutes: number | null = null) =>
  explainPayslip(store, {
    ...{ job: job(), period: january, difference: { gross: pounds(gross), minutes } },
  }).map(({ reason, id }) => `${reason} ${id}`);

beforeEach(() => {
  store = createStore({ sql: openTestCalendar(), now: () => 1 });
  store.change('job', () => {
    for (const id of ['oak', 'elm'])
      store.save('job', {
        ...{ id, name: id, colour: '#123456', nation: 'england', hours: 'fixed' },
        ...{ payOptions: {}, position: 0 },
      });
    store.save('pay_rule', rule('base', { amount: pounds(13) }));
  });
});

it('adds up one job for the whole pay period, and what has been earned so far', () => {
  shift('2027-01-04');
  shift('2027-01-11');
  shift('2027-01-12', { jobId: 'elm' });
  shift('2027-01-13', { status: 'cancelled' });
  expect(read(noon('2027-01-05'))).toMatchObject({ total: pounds(208), earned: pounds(104) });
});
it('says which date needs a rate instead of guessing one', () => {
  shift('2026-03-30');
  const march = { start: '2026-03-01', end: '2026-03-31' };
  expect(read(noon('2027-01-05'), march)).toEqual({ missingRateOn: '2026-03-30' });
});
it('puts leave at the basic rate, and keeps sickness out of the money', () => {
  shift('2027-01-04', { status: 'leave' });
  shift('2027-01-05', { status: 'sick' });
  expect(estimate()).toMatchObject({
    ...{ total: pounds(104), leave: { minutes: 480, amount: pounds(104) }, sickMinutes: 480 },
  });
  store.change('pay', () => store.save('job', { ...job(), payOptions: { holidayPay: 'none' } }));
  expect(estimate().total).toBe(0);
});
it('knows the bank holidays where the job is', () => {
  savePayRule(
    store,
    rule('bank', { kind: 'enhancement', basisPoints: 10_000, bankHolidays: true }),
  );
  shift('2027-01-01');
  expect(estimate().total).toBe(pounds(208));
});
it('checks the minimum wage without the flat payment for a sleep-in', () => {
  savePayRule(
    store,
    rule('sleep', { kind: 'flat', amount: pounds(60), segmentKinds: ['sleep_in'] }),
  );
  const sleepIn = { kind: 'sleep_in' as const, start: '22:00', end: '07:00', activeMinutes: 60 };
  shift('2027-01-04', { segments: [sleepIn] });
  const { total, pay, minimumWage } = estimate();
  expect(total).toBe(pounds(73));
  expect(pay).toMatchObject({ minimumWageMinutes: 60, leftOutOfMinimumWage: pounds(60) });
  expect(minimumWage).toMatchObject({ checked: true, shortfall: 0, averageRate: pounds(13) });
});

describe('changing a rate', () => {
  const sunday = (id: string, part: Partial<NewRow<'pay_rule'>> = {}) =>
    rule(id, { kind: 'enhancement', amount: pounds(1), days: [6], ...part });
  it('leaves earlier pay alone', () => {
    savePayRule(store, sunday('old'));
    const old = store.get('pay_rule', 'old')!;
    savePayRule(store, sunday('new', { amount: pounds(2), effectiveFrom: '2027-01-10' }), old);
    shift('2027-01-03');
    shift('2027-01-10');
    expect(estimate().total).toBe(pounds(208 + 8 + 16));
  });
  it('from the same day takes the old one away', () => {
    savePayRule(store, sunday('old'));
    savePayRule(store, sunday('new', { amount: pounds(2) }), store.get('pay_rule', 'old'));
    shift('2027-01-03');
    expect(estimate().total).toBe(pounds(104 + 16));
  });
});

describe('a payslip', () => {
  const slip = { minutes: 480, gross: pounds(104), deductions: [], net: null, note: null };
  it('is kept with its pay period, and can be taken away and put back', () => {
    savePayslip(store, job(), january, slip);
    savePayslip(store, job(), january, { ...slip, minutes: 500 });
    expect(readPayslip(store, 'oak', january)).toMatchObject({ gross: pounds(104), minutes: 500 });
    expect(payslipsIn(store, 'oak', january)).toHaveLength(1);
    removePayslip(store, 'oak', january);
    expect(payslipsIn(store, 'oak', january)).toEqual([]);
    store.undo();
    expect(payslipsIn(store, 'oak', january)).toHaveLength(1);
  });
  it('can be explained by a missing shift, a late finish or a payment', () => {
    savePayRule(store, rule('each', { kind: 'flat', amount: pounds(5) }));
    shift('2027-01-04');
    shift('2027-01-05', {
      ...{ segments: [{ kind: 'work', start: '08:00', end: '14:00' }] },
      actualSegments: [{ kind: 'work', start: '08:00', end: '15:00' }],
    });
    expect(explain(-109)).toEqual(['shift_missing 2027-01-04']);
    expect(explain(-13, -60)).toEqual(['change_missing 2027-01-05']);
    expect(explain(-10)).toEqual(['payment_missing each']);
    expect(explain(-5)).toEqual(['one_payment_missing each']);
    expect(explain(-50)).toEqual([]);
  });
  it('can be explained by something from before, or a shift that was called off', () => {
    shift('2026-12-20', {
      actualSegments: [{ kind: 'work', start: '08:00', end: '17:00' }],
    });
    shift('2027-01-04');
    shift('2027-01-06', { status: 'swapped' });
    expect(explain(117)).toEqual(['shift_from_before 2026-12-20']);
    expect(explain(13)).toEqual(['change_from_before 2026-12-20']);
    expect(explain(104)).toEqual(['shift_extra 2027-01-06']);
  });
});
