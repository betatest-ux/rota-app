import { type NewRow, type Store, createStore } from '@/db/store';
import { createActions } from '@/services/calendar/actions';
import { checkAverages } from '@/services/hours/hours';
import { type PayEstimate, readPay } from '@/services/pay/pay';

import { openTestCalendar } from '../../../tests/support/node-sqlite';
import {
  cancelTimeOff,
  entitlementFor,
  leaveYearId,
  leaveYearOn,
  planLeave,
  readLeaveYear,
  readSickness,
  saveTimeOff,
} from './leave';

const april = { start: '2026-04-01', end: '2027-03-31' };
const TODAY = '2027-01-06';
const DAY = 8 * 60;

let store: Store;
const job = () => store.get('job', 'oak')!;
const change = (part: Partial<NewRow<'job'>>) =>
  store.change('job', () => store.save('job', { ...job(), ...part }));
const shift = (date: string, part: Partial<NewRow<'shift'>> = {}) =>
  store.change('shift', () =>
    store.save('shift', {
      ...{ id: date, jobId: 'oak', date, status: 'planned' },
      ...{ segments: [{ kind: 'work', start: '08:00', end: '16:00' }] },
      ...{ origin: 'manual', userEdited: false, ...part },
    }),
  );
const book = (startDate: string, endDate: string, part: Partial<NewRow<'leave_booking'>> = {}) =>
  saveTimeOff(store, {
    ...{ id: 'trip', jobId: 'oak', startDate, endDate, minutes: 2 * DAY, kind: 'annual', ...part },
  });
const read = (today = TODAY) => readLeaveYear(store, { job: job(), year: april, today });
const status = (date: string) => store.get('shift', date)?.status;

beforeEach(() => {
  store = createStore({ sql: openTestCalendar(), now: () => 1 });
  store.change('job', () => {
    for (const id of ['oak', 'elm'])
      store.save('job', {
        ...{ id, name: id, colour: '#123456', nation: 'england', hours: 'fixed', position: 0 },
        ...{ payOptions: { leave: { startMonth: 4, startDay: 1 } }, contractedWeeklyMinutes: 2400 },
      });
  });
});

it('knows which leave year a day is in', () => {
  expect(leaveYearOn(job(), TODAY)).toEqual(april);
  expect(leaveYearOn({ payOptions: {} }, TODAY)).toBeNull();
});

describe('a booking', () => {
  beforeEach(() => ['2027-02-01', '2027-02-02', '2027-02-04'].forEach((date) => shift(date)));
  it('marks the shifts it covers, and comes off the allowance', () => {
    book('2027-02-01', '2027-02-03');
    expect(['2027-02-01', '2027-02-02', '2027-02-04'].map(status)).toEqual([
      ...['leave', 'leave', 'planned'],
    ]);
    expect(read()).toMatchObject({
      balance: { total: 224 * 60, booked: 2 * DAY, taken: 0, remaining: 208 * 60 },
      bookings: [{ id: 'trip', stillOn: 0 }],
    });
    expect(read('2027-02-02')).toMatchObject({ taken: DAY, booked: DAY });
  });
  it('can move, be cancelled, and be undone', () => {
    book('2027-02-01', '2027-02-03');
    book('2027-02-02', '2027-02-04');
    expect(['2027-02-01', '2027-02-02', '2027-02-04'].map(status)).toEqual([
      ...['planned', 'leave', 'leave'],
    ]);
    cancelTimeOff(store, 'trip');
    expect(status('2027-02-04')).toBe('planned');
    store.undo();
    expect(status('2027-02-04')).toBe('leave');
    expect(read().bookings).toHaveLength(1);
  });
  it('gives the hours back when one shift is worked after all', () => {
    book('2027-02-01', '2027-02-03');
    const actions = createActions(store, () => 'new');
    actions.setStatus([store.get('shift', '2027-02-01')!], 'planned');
    expect(store.get('leave_booking', 'trip')!.minutes).toBe(DAY);
    expect(read().bookings).toMatchObject([{ stillOn: 1 }]);
    actions.remove(store.get('shift', '2027-02-02')!);
    expect(store.get('leave_booking', 'trip')!.minutes).toBe(0);
  });
  it('leaves other jobs and called-off shifts alone', () => {
    shift('2027-02-01', { id: 'elm', jobId: 'elm' });
    shift('2027-02-03', { status: 'cancelled' });
    book('2027-02-01', '2027-02-03');
    expect(status('elm')).toBe('planned');
    expect(status('2027-02-03')).toBe('cancelled');
  });
  it('across two leave years is shared between them', () => {
    shift('2027-03-31');
    shift('2027-04-01');
    book('2027-03-30', '2027-04-02');
    expect(read()).toMatchObject({ booked: DAY });
  });
  it('of unpaid leave does not touch the allowance or the pay', () => {
    store.change('pay', () =>
      store.save('pay_rule', {
        ...{ id: 'rate', jobId: 'oak', kind: 'base', amount: 130_000, priority: 0 },
        ...{ effectiveFrom: '2026-01-01', segmentKinds: [], days: [] },
        ...{ bankHolidays: false, wholeShift: false },
      }),
    );
    const pay = () => {
      const period = { start: '2027-02-01', end: '2027-02-28' };
      return (readPay(store, { job: job(), period, now: 0 }) as PayEstimate).total;
    };
    book('2027-02-01', '2027-02-03');
    expect(pay()).toBe(3_120_000);
    book('2027-02-01', '2027-02-03', { kind: 'unpaid' });
    expect(pay()).toBe(1_040_000);
    expect(read()).toMatchObject({ booked: 0, bookings: [{ kind: 'unpaid' }] });
  });
});

it('counts leave put straight on the calendar', () => {
  shift('2027-02-01', { status: 'leave' });
  expect(read()).toMatchObject({ booked: DAY, single: [{ id: '2027-02-01' }] });
});

describe('entitlement', () => {
  const found = () => entitlementFor(store, job(), april, TODAY);
  it('is the legal minimum, a share for part of a year, or what the contract says', () => {
    expect(found()).toEqual({ from: 'law', minutes: 224 * 60 });
    change({ startDate: '2026-10-01' });
    expect(found()).toEqual({ from: 'law', minutes: Math.ceil((224 * 60 * 182) / 365) });
    store.change('leave', () =>
      store.save('leave_year', {
        ...{ id: leaveYearId('oak', april), jobId: 'oak', unit: 'hours' },
        ...{ startDate: april.start, endDate: april.end },
        ...{ entitlementMinutes: 15_000, carriedOverMinutes: 600 },
      }),
    );
    expect(found()).toEqual({ from: 'contract', minutes: 15_000 });
    expect(read().balance?.total).toBe(15_600);
    // The contract carries on next year. What was carried over does not.
    const next = { start: '2027-04-01', end: '2028-03-31' };
    expect(readLeaveYear(store, { job: job(), year: next, today: TODAY })).toMatchObject({
      ...{ entitlement: { from: 'contract', minutes: 15_000 }, carriedOverMinutes: 0 },
    });
  });
  it('says what is missing', () => {
    change({ contractedWeeklyMinutes: null });
    expect(found()).toEqual({ from: 'unknown', reason: 'no_hours' });
    expect(read().balance).toBeNull();
  });
  it('builds up from hours worked in each pay period that has ended', () => {
    change({ hours: 'irregular' });
    // 24 hours in December is 2.9 hours of leave, and 8 in January is 0.97.
    ['2026-12-01', '2026-12-02', '2026-12-03', '2027-01-04'].forEach((date) => shift(date));
    expect(found()).toEqual({ from: 'hours', minutes: 180, expected: 240, since: '2026-12-01' });
    change({ nation: 'northern_ireland' });
    expect(found()).toEqual({ from: 'unknown', reason: 'no_rate_in_law' });
  });
});

it('keeps a log of sickness in spells', () => {
  ['2026-12-01', '2026-12-02'].forEach((date) => shift(date, { status: 'sick' }));
  shift('2026-12-10');
  shift('2026-12-20');
  book('2026-12-19', '2026-12-22', { id: 'flu', kind: 'sick', minutes: DAY });
  expect(status('2026-12-20')).toBe('sick');
  expect(readSickness(store, job(), april)).toEqual([
    { start: '2026-12-19', end: '2026-12-22', minutes: DAY, shifts: 1, bookingId: 'flu' },
    { start: '2026-12-01', end: '2026-12-02', minutes: 2 * DAY, shifts: 2, bookingId: null },
  ]);
  expect(read().bookings).toEqual([]);
});

it('leaves the whole of a holiday out of the 48-hour average', () => {
  shift('2026-12-01');
  shift('2026-12-10');
  book('2026-12-07', '2026-12-13');
  expect(checkAverages(store, '2026-12-27')?.week.excludedDays).toBe(7);
  book('2026-12-07', '2026-12-13', { kind: 'unpaid' });
  expect(checkAverages(store, '2026-12-27')?.week.excludedDays).toBe(0);
});

describe('the planner', () => {
  const march = { start: '2027-03-01', end: '2027-03-31' };
  const plan = (month = march, today = TODAY) =>
    planLeave(store, { job: job(), month, today, maxShifts: 1, budgetMinutes: 2400 });
  beforeEach(() => ['2027-03-08', '2027-03-20'].forEach((date) => shift(date)));
  it('finds the longest break, and keeps clear of other jobs', () => {
    expect(plan()[0]).toMatchObject({ start: '2027-03-09', end: '2027-04-14', shifts: 1 });
    shift('2027-03-25', { jobId: 'elm' });
    expect(plan()[0]).toMatchObject({ start: '2027-02-15', end: '2027-03-19', shifts: 1 });
  });
  it('never suggests days that have gone', () => {
    expect(plan(march, '2027-03-10')[0]).toMatchObject({ start: '2027-03-10' });
    expect(plan(march, '2027-04-01')).toEqual([]);
  });
});
