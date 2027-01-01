import * as fc from 'fast-check';

import type { Duty, SegmentInput } from '../shifts/duty';
import { toMinute, wallClock } from '../time/london';
import { addDays, weekday } from '../time/periods';
import { grossPay, type PayTerms } from './gross';

const pounds = (value: number) => Math.round(value * 10_000);
const may = { start: '2026-05-01', end: '2026-05-31' };
const base = [{ amount: pounds(12), effectiveFrom: '2024-01-01' }];
const duty = (
  date: string,
  start: string,
  end: string,
  extra: Partial<SegmentInput> = {},
): Duty => ({
  id: `${date} ${start}`,
  jobId: 'home',
  date,
  segments: [{ kind: 'work', start, end, ...extra }],
});
const pay = (duties: Duty[], terms: Partial<PayTerms> = {}, period = may) =>
  grossPay({ duties, period, terms: { baseRates: base, ...terms } });
const line = (result: ReturnType<typeof pay>, kind: string) =>
  result.lines.filter((l) => l.kind === kind).map((l) => [l.minutes, l.amount]);

test('a pay rise never changes earlier pay', () => {
  const rise = [...base, { amount: pounds(13), effectiveFrom: '2026-05-10' }];
  const result = pay([duty('2026-05-09', '09:00', '17:00'), duty('2026-05-10', '09:00', '17:00')], {
    baseRates: rise,
  });
  expect(line(result, 'basic')).toEqual([
    [480, pounds(96)],
    [480, pounds(104)],
  ]);
});

test('a kind of work can have its own rate', () => {
  const baseRates = [
    ...base,
    { amount: pounds(12.71), effectiveFrom: '2024-01-01', kind: 'training' as const },
  ];
  const result = pay(
    [
      duty('2026-05-09', '09:00', '10:00', { kind: 'training' }),
      duty('2026-05-10', '09:00', '10:00'),
    ],
    { baseRates },
  );
  expect(result.total).toBe(pounds(24.71));
  expect(result.minimumWagePay).toBe(pounds(24.71));
});

test('no rate for a date is refused, not guessed', () => {
  expect(() => pay([duty('2026-05-09', '09:00', '17:00')], { baseRates: [] })).toThrow(RangeError);
});

test('a shift belongs to the period it starts in', () => {
  const nights = [duty('2026-04-30', '21:00', '07:00'), duty('2026-05-31', '21:00', '07:00')];
  expect(pay(nights).paidMinutes).toBe(600);
});

describe('enhancements', () => {
  const night = {
    id: 'night',
    extra: { type: 'amount' as const, amount: pounds(1) },
    from: '22:00',
    to: '06:00',
  };
  const weekend = {
    id: 'weekend',
    extra: { type: 'percent' as const, basisPoints: 5000 },
    days: [5, 6],
  };

  test('only hours in the window earn it', () => {
    expect(
      line(pay([duty('2026-05-04', '20:00', '08:00')], { enhancements: [night] }), 'enhancement'),
    ).toEqual([[480, pounds(8)]]);
  });

  test('a Friday night earns the weekend rate from midnight', () => {
    expect(
      line(pay([duty('2026-05-08', '20:00', '08:00')], { enhancements: [weekend] }), 'enhancement'),
    ).toEqual([[480, pounds(48)]]);
  });

  test('or the whole shift can follow the day it starts', () => {
    const whole = { ...weekend, wholeShift: true };
    expect(
      line(pay([duty('2026-05-08', '20:00', '08:00')], { enhancements: [whole] }), 'enhancement'),
    ).toEqual([]);
    expect(
      line(pay([duty('2026-05-10', '20:00', '08:00')], { enhancements: [whole] }), 'enhancement'),
    ).toEqual([[720, pounds(72)]]);
  });

  test('they stack, or the highest wins', () => {
    const both = { enhancements: [night, weekend] };
    const shift = [duty('2026-05-09', '20:00', '08:00')];
    expect(pay(shift, both).total).toBe(pounds(144 + 8 + 72));
    expect(pay(shift, { ...both, combine: 'highest' }).total).toBe(pounds(144 + 72));
  });

  test('bank holidays use the dates given', () => {
    const bank = {
      id: 'bank',
      extra: { type: 'percent' as const, basisPoints: 10_000 },
      bankHolidays: true,
    };
    const terms: PayTerms = { baseRates: base, enhancements: [bank] };
    const run = (dates: string[]) =>
      grossPay({
        duties: [duty('2026-05-04', '09:00', '17:00')],
        period: may,
        terms,
        bankHolidays: new Set(dates),
      }).total;
    expect(run(['2026-05-04'])).toBe(pounds(192));
    expect(run([])).toBe(pounds(96));
  });

  test('can be limited to a kind of work', () => {
    const waking = { ...night, kinds: ['waking_night' as const] };
    expect(
      line(pay([duty('2026-05-04', '20:00', '08:00')], { enhancements: [waking] }), 'enhancement'),
    ).toEqual([]);
  });

  test('both hours of a repeated hour count', () => {
    const early = { ...night, from: '01:00', to: '02:00' };
    const october = { start: '2027-10-01', end: '2027-10-31' };
    expect(
      line(
        pay([duty('2027-10-30', '21:00', '07:00')], { enhancements: [early] }, october),
        'enhancement',
      ),
    ).toEqual([[120, pounds(2)]]);
  });

  test('an unpaid break is shared across the shift', () => {
    const shift = duty('2026-05-04', '18:00', '02:00', { unpaidBreakMinutes: 60 });
    expect(line(pay([shift], { enhancements: [night] }), 'enhancement')).toEqual([
      [210, pounds(3.5)],
    ]);
  });
});

describe('overtime', () => {
  const extra = { type: 'percent' as const, basisPoints: 5000 };
  const week = ['2026-05-04', '2026-05-05', '2026-05-06', '2026-05-07'].map((d) =>
    duty(d, '08:00', '20:00'),
  );

  test('starts after the daily threshold', () => {
    expect(
      line(
        pay(week.slice(0, 1), { overtime: { per: 'day', afterMinutes: 600, extra } }),
        'overtime',
      ),
    ).toEqual([[120, pounds(12)]]);
  });
  test('exactly at the threshold there is none', () => {
    expect(
      line(pay(week, { overtime: { per: 'week', afterMinutes: 48 * 60, extra } }), 'overtime'),
    ).toEqual([]);
    expect(
      line(pay(week, { overtime: { per: 'week', afterMinutes: 48 * 60 - 1, extra } }), 'overtime'),
    ).toEqual([[1, pounds(0.1)]]);
  });
  test('a week that began in the last pay period still counts', () => {
    const duties = ['2026-04-27', '2026-04-28', '2026-04-29', '2026-05-01'].map((d) =>
      duty(d, '08:00', '20:00'),
    );
    expect(
      line(pay(duties, { overtime: { per: 'week', afterMinutes: 40 * 60, extra } }), 'overtime'),
    ).toEqual([[480, pounds(48)]]);
  });
  test('can run over a month or a pay period', () => {
    const duties = [duty('2026-04-30', '08:00', '20:00'), ...week];
    const terms = (per: 'month' | 'pay_period') => ({
      overtime: { per, afterMinutes: 47 * 60, extra },
    });
    expect(line(pay(duties, terms('month')), 'overtime')).toEqual([[60, pounds(6)]]);
    expect(line(pay(duties, terms('pay_period')), 'overtime')).toEqual([[60, pounds(6)]]);
  });
  test('highest wins covers overtime too', () => {
    const night = {
      id: 'night',
      extra: { type: 'amount' as const, amount: pounds(9) },
      from: '18:00',
      to: '20:00',
    };
    const result = pay(week.slice(0, 1), {
      enhancements: [night],
      overtime: { per: 'day', afterMinutes: 600, extra },
      combine: 'highest',
    });
    expect(result.total).toBe(pounds(144 + 18));
  });
});

describe('flat payments', () => {
  test('are paid for each sleep-in, on call and shift', () => {
    const duties = [
      duty('2026-05-04', '22:00', '07:00', { kind: 'sleep_in' }),
      duty('2026-05-05', '22:00', '07:00', { kind: 'on_call_home' }),
      duty('2026-05-06', '09:00', '10:00'),
    ];
    const result = pay(duties, {
      flatPayments: [
        { id: 'sleep_in', per: 'sleep_in', amount: pounds(60) },
        { id: 'on_call_home', per: 'on_call_home', amount: pounds(20) },
        { id: 'shift', per: 'shift', amount: pounds(5) },
      ],
    });
    expect(result.total).toBe(pounds(60 + 20 + 15 + 12));
    expect(result.leftOutOfMinimumWage).toBe(pounds(95));
    expect(result.minimumWagePay).toBe(pounds(12));
  });
});

describe('clock changes', () => {
  const autumn = [duty('2027-10-30', '21:00', '07:00')];
  const spring = [duty('2027-03-27', '21:00', '07:00')];
  const run = (duties: Duty[], clockChangePay?: 'real' | 'flat') =>
    pay(duties, { clockChangePay }, { start: '2027-01-01', end: '2027-12-31' });

  test('real hours unless the employer pays a flat night', () => {
    expect(run(autumn).total).toBe(pounds(132));
    expect(run(autumn, 'flat').total).toBe(pounds(120));
    expect(run(spring, 'flat').total).toBe(pounds(120));
  });
  test('the minimum wage check always uses real hours', () => {
    expect(run(autumn, 'flat')).toMatchObject({
      minimumWageMinutes: 660,
      minimumWagePay: pounds(120),
    });
    expect(run(spring, 'flat')).toMatchObject({
      minimumWageMinutes: 540,
      minimumWagePay: pounds(108),
    });
  });
});

test('pay for a paid break is left out of the minimum wage check', () => {
  const result = pay([duty('2026-05-04', '09:00', '17:00', { paidBreakMinutes: 60 })]);
  expect(result).toMatchObject({
    total: pounds(96),
    minimumWageMinutes: 420,
    minimumWagePay: pounds(84),
  });
});

test('every line is whole pence, and lines add up to the total', () => {
  const arbitrary = fc.record({
    day: fc.integer({ min: 1, max: 28 }),
    start: fc.integer({ min: 0, max: 23 }),
    length: fc.integer({ min: 1, max: 23 }),
    rate: fc.integer({ min: 100_000, max: 300_000 }),
  });
  const hour = (h: number) => `${String(h % 24).padStart(2, '0')}:17`;
  fc.assert(
    fc.property(arbitrary, ({ day, start, length, rate }) => {
      const shift = duty(
        `2026-05-${String(day).padStart(2, '0')}`,
        hour(start),
        hour(start + length),
      );
      const result = pay([shift], {
        baseRates: [{ amount: rate, effectiveFrom: '2024-01-01' }],
        enhancements: [
          {
            id: 'night',
            extra: { type: 'percent', basisPoints: 3333 },
            from: '22:00',
            to: '06:00',
          },
          { id: 'day', extra: { type: 'percent', basisPoints: 3333 }, from: '06:00', to: '22:00' },
        ],
      });
      expect(result.lines.every((l) => Number.isInteger(l.amount) && l.amount % 100 === 0)).toBe(
        true,
      );
      expect(result.lines.reduce((sum, l) => sum + l.amount, 0)).toBe(result.total);
      const enhanced = result.lines.filter((l) => l.kind === 'enhancement');
      expect(enhanced.reduce((sum, l) => sum + l.minutes, 0)).toBe(result.paidMinutes);
    }),
  );
});

test('matches a slow count of every single minute, clock changes included', () => {
  const changes = [
    '2026-03-28',
    '2026-03-29',
    '2026-10-24',
    '2026-10-25',
    '2027-03-27',
    '2027-10-30',
    '2027-10-31',
  ];
  const date = fc.oneof(
    fc.constantFrom(...changes),
    fc.integer({ min: 0, max: 800 }).map((d) => addDays('2026-01-01', d)),
  );
  const clock = fc
    .integer({ min: 0, max: 95 })
    .map(
      (q) =>
        `${String(Math.floor(q / 4)).padStart(2, '0')}:${String((q % 4) * 15).padStart(2, '0')}`,
    );
  const outsideChange = clock.filter((t) => t < '01:00' || t >= '02:00');
  const window = fc.uniqueArray(clock, { minLength: 2, maxLength: 2 });
  fc.assert(
    fc.property(
      date,
      fc.uniqueArray(outsideChange, { minLength: 2, maxLength: 2 }),
      window,
      fc.subarray([0, 1, 2, 3, 4, 5, 6]),
      (day, [start, end], [from, to], days) => {
        const enhancement = {
          id: 'x',
          extra: { type: 'amount' as const, amount: pounds(1) },
          from,
          to,
          days,
        };
        const result = pay(
          [duty(day, start!, end!)],
          { enhancements: [enhancement] },
          { start: day, end: day },
        );
        let expected = 0;
        const last = toMinute(end! > start! ? day : addDays(day, 1), end!);
        for (let minute = toMinute(day, start!); minute < last; minute += 15) {
          const now = wallClock(minute);
          const inside =
            from! < to! ? now.time >= from! && now.time < to! : now.time >= from! || now.time < to!;
          if (inside && days.includes(weekday(now.date))) expected += 15;
        }
        const found = result.lines
          .filter((l) => l.kind === 'enhancement')
          .reduce((sum, l) => sum + l.minutes, 0);
        expect(found).toBe(expected);
      },
    ),
    { numRuns: 300 },
  );
});

test('hourly rates on a line are whole units of money', () => {
  const result = pay([duty('2026-05-04', '09:00', '17:00')], {
    baseRates: [{ amount: 123_451, effectiveFrom: '2024-01-01' }],
    overtime: { per: 'day', afterMinutes: 0, extra: { type: 'percent', basisPoints: 3333 } },
  });
  expect(result.lines.every((l) => Number.isInteger(l.rate))).toBe(true);
});

describe('edges', () => {
  test('kinds of flat payment that did not happen are not listed', () => {
    const result = pay([duty('2026-05-04', '09:00', '10:00')], {
      flatPayments: [{ id: 'sleep_in', per: 'sleep_in', amount: pounds(60) }],
    });
    expect(result.lines.map((l) => l.kind)).toEqual(['basic']);
  });
  test('a flat clock-change night also works with an unpaid break', () => {
    const nights = [duty('2027-10-30', '21:00', '07:00', { unpaidBreakMinutes: 60 })];
    const result = pay(
      nights,
      { clockChangePay: 'flat' },
      { start: '2027-10-01', end: '2027-10-31' },
    );
    expect(result).toMatchObject({ paidMinutes: 540, minimumWageMinutes: 600 });
  });
  test('time awake in a sleep-in is never adjusted for the clocks', () => {
    const night = [duty('2027-10-30', '21:00', '07:00', { kind: 'sleep_in', activeMinutes: 90 })];
    const result = pay(
      night,
      { clockChangePay: 'flat' },
      { start: '2027-10-01', end: '2027-10-31' },
    );
    expect(result.paidMinutes).toBe(90);
  });
  test('pay for a paid break is left out even on a longer clock-change night', () => {
    const night = [duty('2027-10-30', '21:00', '07:00', { paidBreakMinutes: 60 })];
    const result = pay(
      night,
      { clockChangePay: 'flat' },
      { start: '2027-10-01', end: '2027-10-31' },
    );
    expect(result).toMatchObject({ minimumWageMinutes: 600, minimumWagePay: pounds(108) });
  });
  test('overtime over a pay period includes its last day', () => {
    const extra = { type: 'amount' as const, amount: pounds(1) };
    const duties = [duty('2026-05-30', '08:00', '18:00'), duty('2026-05-31', '08:00', '18:00')];
    const result = pay(duties, { overtime: { per: 'pay_period', afterMinutes: 600, extra } });
    expect(line(result, 'overtime')).toEqual([[600, pounds(10)]]);
  });
});

describe('order and thresholds', () => {
  const extra = { type: 'amount' as const, amount: pounds(1) };
  const dear = [
    { amount: pounds(12), effectiveFrom: '2024-01-01' },
    { amount: pounds(20), effectiveFrom: '2026-05-05' },
  ];

  test('overtime falls on the later shift, whatever order they are given in', () => {
    const duties = [duty('2026-05-05', '08:00', '18:00'), duty('2026-05-04', '08:00', '18:00')];
    const overtime = {
      per: 'week' as const,
      afterMinutes: 600,
      extra: { type: 'percent' as const, basisPoints: 10_000 },
    };
    expect(pay(duties, { baseRates: dear, overtime }).total).toBe(pounds(120 + 200 + 200));
  });
  test('monthly overtime starts again each month, even inside one pay period', () => {
    const duties = [duty('2026-05-31', '08:00', '18:00'), duty('2026-06-01', '08:00', '18:00')];
    const period = { start: '2026-05-22', end: '2026-06-21' };
    const run = (per: 'month' | 'pay_period') =>
      line(pay(duties, { overtime: { per, afterMinutes: 600, extra } }, period), 'overtime');
    expect(run('month')).toEqual([]);
    expect(run('pay_period')).toEqual([[600, pounds(10)]]);
  });
  test('the first day of a pay period counts towards its overtime', () => {
    const duties = [duty('2026-05-01', '08:00', '18:00'), duty('2026-05-02', '08:00', '18:00')];
    expect(
      line(pay(duties, { overtime: { per: 'pay_period', afterMinutes: 600, extra } }), 'overtime'),
    ).toEqual([[600, pounds(10)]]);
  });
  test('a window from midnight to midnight is the whole day', () => {
    const all = { id: 'all', extra, from: '00:00', to: '00:00' };
    expect(
      line(pay([duty('2026-05-04', '08:00', '18:00')], { enhancements: [all] }), 'enhancement'),
    ).toEqual([[600, pounds(10)]]);
  });
});

describe('rules that change', () => {
  const days = ['2026-05-09', '2026-05-10'].map((date) => duty(date, '09:00', '17:00'));
  const before = { endsOn: '2026-05-09' };
  const after = { startsOn: '2026-05-10' };
  const amount = (value: number) => ({ type: 'amount' as const, amount: pounds(value) });
  test('a new extra rate or flat payment leaves earlier shifts alone', () => {
    const result = pay(days, {
      enhancements: [
        { id: 'old', extra: amount(1), ...before },
        { id: 'new', extra: amount(2), ...after },
      ],
      flatPayments: [
        { id: 'then', per: 'shift', amount: pounds(5), ...before },
        { id: 'now', per: 'shift', amount: pounds(7), ...after },
      ],
    });
    expect(result.lines.map(({ id, amount: paid }) => [id, paid / 10_000])).toEqual(
      expect.arrayContaining([
        ...[
          ['old', 8],
          ['new', 16],
          ['then', 5],
          ['now', 7],
        ],
      ]),
    );
    expect(result.total).toBe(pounds(192 + 24 + 12));
  });
  test('overtime starts from its date, but earlier hours still count towards it', () => {
    const overtime = { per: 'week' as const, afterMinutes: 600, extra: amount(6) };
    const week = ['2026-05-04', '2026-05-05', '2026-05-06'].map((d) => duty(d, '09:00', '17:00'));
    expect(line(pay(week, { overtime }), 'overtime')).toEqual([[840, pounds(84)]]);
    expect(
      line(pay(week, { overtime: { ...overtime, startsOn: '2026-05-06' } }), 'overtime'),
    ).toEqual([[480, pounds(48)]]);
  });
});

test('with several overtime rules, each minute gets only the highest', () => {
  const week = [0, 1, 2, 3, 4].map((d) => duty(addDays('2026-05-04', d), '08:00', '18:00'));
  const half = { type: 'percent' as const, basisPoints: 5000 };
  const double = { type: 'percent' as const, basisPoints: 10_000 };
  const overtime = [
    { id: 'after-40', per: 'week' as const, afterMinutes: 40 * 60, extra: half },
    { id: 'after-48', per: 'week' as const, afterMinutes: 48 * 60, extra: double },
  ];
  const result = pay(week, { overtime });
  const found = result.lines.map(({ id, minutes, amount }) => [id, minutes, amount / 10_000]);
  expect(found).toEqual(
    expect.arrayContaining([
      ['after-40', 480, 48],
      ['after-48', 120, 24],
    ]),
  );
  expect(pay(week, { overtime: [...overtime].reverse() }).total).toBe(result.total);
  // The same answer as counting it in two goes.
  const daily = { id: 'day', per: 'day' as const, afterMinutes: 540, extra: double };
  const both = pay(week, { overtime: [overtime[0]!, daily] });
  expect(both.total).toBe(pounds(600 + 5 * 12 + 9 * 6));
});
