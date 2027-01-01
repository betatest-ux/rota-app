import { bestLeave } from './planner';
import {
  irregularAccrual,
  leaveBalance,
  regularEntitlement,
  rolledUpHolidayPay,
} from './entitlement';

const year = { start: '2026-04-01', end: '2027-03-31' };
const regular = (weeklyHours: number, daysPerWeek: number, more = {}) => {
  const found = regularEntitlement({
    weeklyMinutes: weeklyHours * 60,
    daysPerWeek,
    nation: 'england',
    leaveYear: year,
    ...more,
  });
  return found.calculated && found.minutes / 60;
};

test('5.6 weeks, in hours', () => {
  expect(regular(40, 5)).toBe(224);
  expect(regular(38.5, 3.5)).toBeCloseTo(215.6);
});
test('capped at 28 days', () => {
  expect(regular(48, 6)).toBe(224);
});
test('someone who starts part way through gets a share, rounded up to a minute', () => {
  expect(regular(40, 5, { employmentStart: '2026-01-01' })).toBe(224);
  const found = regularEntitlement({
    weeklyMinutes: 2400,
    daysPerWeek: 5,
    nation: 'wales',
    leaveYear: year,
    employmentStart: '2026-10-01',
  });
  expect(found).toEqual({ calculated: true, minutes: Math.ceil((13_440 * 182) / 365) });
});
test('unknown years are not guessed', () => {
  const old = { start: '2020-04-01', end: '2021-03-31' };
  expect(
    regularEntitlement({ weeklyMinutes: 2400, daysPerWeek: 5, nation: 'england', leaveYear: old }),
  ).toEqual({ calculated: false, reason: 'too_early' });
});

describe('irregular hours', () => {
  const accrue = (
    workedMinutes: number,
    nation: 'england' | 'northern_ireland' = 'england',
    leaveYearStart = '2026-04-01',
  ) => irregularAccrual({ workedMinutes, nation, leaveYearStart });

  test('under half an hour rounds down, half an hour or more rounds up', () => {
    expect(accrue(248)).toMatchObject({ minutes: 0 });
    expect(accrue(249)).toMatchObject({ minutes: 60 });
  });
  test('Northern Ireland law sets no 12.07% rate', () => {
    expect(accrue(7800, 'northern_ireland')).toEqual({
      calculated: false,
      reason: 'no_rate_in_law',
    });
  });
  test('leave years before 1 April 2024 followed other rules', () => {
    expect(accrue(7800, 'england', '2024-01-01')).toEqual({
      calculated: false,
      reason: 'too_early',
    });
  });
  test('rolled-up holiday pay is a separate line in whole pence', () => {
    expect(
      rolledUpHolidayPay({ pay: 3_650_000, nation: 'england', leaveYearStart: '2026-04-01' }),
    ).toEqual({ calculated: true, amount: 440_600 });
    expect(
      rolledUpHolidayPay({
        pay: 3_650_000,
        nation: 'northern_ireland',
        leaveYearStart: '2026-04-01',
      }),
    ).toEqual({ calculated: false, reason: 'no_rate_in_law' });
  });
});

test('booked, taken and remaining', () => {
  const bookings = [
    { date: '2026-03-31', minutes: 999 },
    { date: '2026-05-01', minutes: 600 },
    { date: '2026-06-01', minutes: 720 },
    { date: '2026-06-02', minutes: 720 },
  ];
  expect(
    leaveBalance({
      entitlementMinutes: 13_440,
      carriedOverMinutes: 480,
      bookings,
      leaveYear: year,
      today: '2026-06-01',
    }),
  ).toEqual({
    total: 13_920,
    taken: 600,
    booked: 1440,
    remaining: 11_880,
  });
});

describe('leave planner', () => {
  // Four on, four off from 1 June.
  const workMinutes = new Map(
    Array.from({ length: 61 }, (_, i) => i)
      .filter((i) => i % 8 < 4)
      .map((i) => [
        `2026-0${i < 30 ? 6 : 7}-${String((i < 30 ? i : i - 30) + 1).padStart(2, '0')}`,
        660,
      ]),
  );
  test('one run of shifts off joins two runs of days off', () => {
    const [best] = bestLeave({
      workMinutes,
      from: '2026-06-01',
      to: '2026-06-30',
      budgetMinutes: 2640,
    });
    expect(best).toEqual({
      start: '2026-06-05',
      end: '2026-06-16',
      days: 12,
      leaveMinutes: 2640,
      shifts: 4,
    });
  });
  test('a smaller allowance gives a shorter run', () => {
    const [best] = bestLeave({
      workMinutes,
      from: '2026-06-01',
      to: '2026-06-30',
      budgetMinutes: 1320,
    });
    expect(best).toMatchObject({ days: 6, leaveMinutes: 1320 });
  });
  test('nothing to suggest when nothing would be saved', () => {
    expect(
      bestLeave({ workMinutes, from: '2026-06-01', to: '2026-06-30', budgetMinutes: 0 }),
    ).toEqual([]);
  });
});

test('someone who starts after the leave year ends has no entitlement in it', () => {
  expect(regular(40, 5, { employmentStart: '2027-06-01' })).toBe(0);
  expect(
    leaveBalance({ entitlementMinutes: 60, bookings: [], leaveYear: year, today: '2026-06-01' })
      .remaining,
  ).toBe(60);
});

describe('leave planner choices', () => {
  const plan = (dates: Record<string, number>, budgetMinutes: number, limit?: number) =>
    bestLeave({
      workMinutes: new Map(Object.entries(dates)),
      from: '2026-06-01',
      to: '2026-06-10',
      budgetMinutes,
      limit,
    });
  // Off: 1-2, 4-5, 7-8 and 10 June.
  const rota = { '2026-06-03': 600, '2026-06-06': 480, '2026-06-09': 600 };

  test('for the same days off, the one using less leave comes first', () => {
    expect(plan(rota, 600)[0]).toMatchObject({
      start: '2026-06-04',
      end: '2026-06-08',
      leaveMinutes: 480,
    });
  });
  test('ideas never share a day', () => {
    const ideas = plan(rota, 600);
    for (const [i, idea] of ideas.entries()) {
      for (const other of ideas.slice(i + 1)) {
        expect(idea.end < other.start || other.end < idea.start).toBe(true);
      }
    }
  });
  test('no more than the number asked for', () => {
    expect(plan(rota, 600, 1)).toHaveLength(1);
  });
});

test('leave on the first and last day of the leave year counts', () => {
  const bookings = [
    { date: '2026-04-01', minutes: 60 },
    { date: '2027-03-31', minutes: 120 },
    { date: '2027-04-01', minutes: 999 },
  ];
  expect(
    leaveBalance({ entitlementMinutes: 600, bookings, leaveYear: year, today: '2026-06-01' }),
  ).toMatchObject({ taken: 60, booked: 120 });
});
test('the planner uses the last day it is given', () => {
  const workMinutes = new Map([['2026-06-10', 600]]);
  const plan = (from: string) =>
    bestLeave({ workMinutes, from, to: '2026-06-10', budgetMinutes: 600 })[0];
  expect(plan('2026-06-08')).toMatchObject({ end: '2026-06-10', days: 3 });
  expect(plan('2026-06-10')).toMatchObject({ start: '2026-06-10', days: 1 });
});

describe('examples the government gives', () => {
  test('GOV.UK: 30 hours over 4 days is 22.4 days of 7.5 hours', () => {
    expect(regular(30, 4)).toBe(168);
  });
  test('nidirect: four 12-hour shifts on, four off is 19.6 shifts of 12 hours', () => {
    expect(regular(42, 3.5, { nation: 'northern_ireland' })).toBeCloseTo(235.2);
  });
});
test('someone who leaves part way through gets a share', () => {
  expect(regular(40, 5, { employmentEnd: '2026-09-30' })).toBeCloseTo((224 * 183) / 365, 1);
  expect(regular(40, 5, { employmentEnd: '2028-01-01' })).toBe(224);
});

describe('leave planner limits', () => {
  // Work on Mondays and Tuesdays, 7 June 2027 being a Monday.
  const dates = ['2027-06-07', '2027-06-08', '2027-06-14', '2027-06-15'];
  const plan = (more: Partial<Parameters<typeof bestLeave>[0]>) =>
    bestLeave({
      workMinutes: new Map(dates.map((date) => [date, 600])),
      ...{ from: '2027-05-25', to: '2027-06-30', budgetMinutes: 99_999, ...more },
    });
  test('no more shifts than asked for', () => {
    expect(plan({ maxShifts: 2 })[0]).toMatchObject({ shifts: 2, leaveMinutes: 1200 });
  });
  test('a shift with no paid hours still has to be taken off', () => {
    const workMinutes = new Map([['2027-06-07', 0]]);
    expect(plan({ workMinutes, maxShifts: 0 })).toEqual([]);
    expect(plan({ workMinutes, maxShifts: 1 })[0]).toMatchObject({ shifts: 1, leaveMinutes: 0 });
  });
  test('another job is in the way', () => {
    const [best] = plan({ blocked: new Set(['2027-06-10', '2027-06-20']) });
    expect(best).toMatchObject({ start: '2027-05-25', end: '2027-06-09' });
  });
  test('the leave is in the month asked for, and the days around it need not be', () => {
    const within = { start: '2027-06-14', end: '2027-06-30' };
    const [best] = plan({ within, maxShifts: 2 });
    expect(best).toEqual({
      ...{ start: '2027-06-09', end: '2027-06-30', days: 22, shifts: 2, leaveMinutes: 1200 },
    });
  });
});
