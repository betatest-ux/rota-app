import type { Duty, SegmentInput } from '../shifts/duty';
import { breaks, dailyRest, longDays, weeklyRest, youngWorkerChecks } from './rest';

const adult = { nation: 'england', young: false } as const;
const young = { nation: 'england', young: true } as const;
let next = 0;
const shift = (
  date: string,
  start: string,
  end: string,
  extra: Partial<SegmentInput> = {},
): Duty => ({
  id: `s${++next}`,
  jobId: 'home',
  date,
  segments: [{ kind: 'work', start, end, ...extra }],
});

describe('daily rest', () => {
  const gap = (nextStart: string, who: typeof adult | typeof young = adult) =>
    dailyRest(
      [shift('2026-05-04', '09:00', '20:00'), shift('2026-05-05', nextStart, '15:00')],
      who,
    );

  test.each([
    ['one minute short', '06:59', 1],
    ['exactly 11 hours', '07:00', undefined],
    ['one minute over', '07:01', undefined],
  ])('%s', (_name, start, short) => expect(gap(start)[0]?.shortMinutes).toBe(short));

  test('under 18s need 12 hours', () => {
    expect(gap('07:59', young)[0]?.shortMinutes).toBe(1);
    expect(gap('08:00', young)).toEqual([]);
  });

  test('two shifts in one working day are not a missed rest', () => {
    const day = [shift('2026-05-04', '07:00', '11:00'), shift('2026-05-04', '17:00', '21:00')];
    expect(dailyRest(day, adult)).toEqual([]);
    expect(dailyRest([...day, shift('2026-05-05', '07:00', '11:00')], adult)[0]?.restMinutes).toBe(
      600,
    );
  });

  test('a clock change in the gap is counted', () => {
    const late = shift('2027-03-27', '12:00', '20:00');
    expect(dailyRest([late, shift('2027-03-28', '07:00', '15:00')], adult)[0]?.shortMinutes).toBe(
      60,
    );
  });

  test('being on call at home during the gap is pointed out, and is not work', () => {
    const [found] = dailyRest(
      [
        shift('2026-05-04', '09:00', '20:00'),
        shift('2026-05-04', '20:00', '05:00', { kind: 'on_call_home' }),
        shift('2026-05-05', '05:00', '12:00'),
      ],
      adult,
    );
    expect(found).toMatchObject({ restMinutes: 540, onCallAtHome: true });
  });

  test('overlapping shifts leave no rest, not less than none', () => {
    const found = dailyRest(
      [shift('2026-05-04', '20:00', '08:00'), shift('2026-05-05', '07:00', '15:00')],
      adult,
    );
    expect(found[0]).toMatchObject({ restMinutes: 0, shortMinutes: 660 });
  });
});

describe('long working days', () => {
  test.each([
    ['13 hours leaves room for 11 hours of rest', '20:00', undefined],
    ['13 hours and a minute does not', '20:01', 1],
  ])('%s', (_name, end, short) => {
    expect(longDays([shift('2026-05-04', '07:00', end)], adult)[0]?.shortMinutes).toBe(short);
  });

  test('a late, sleep-in and early misses the whole 11 hours', () => {
    const duty: Duty = {
      id: 'd',
      jobId: 'home',
      date: '2026-05-04',
      segments: [
        { kind: 'work', start: '14:00', end: '22:30' },
        { kind: 'sleep_in', start: '22:30', end: '07:00' },
        { kind: 'work', start: '07:00', end: '14:30' },
      ],
    };
    expect(longDays([duty], adult)[0]).toMatchObject({ dayMinutes: 1470, shortMinutes: 660 });
  });
});

describe('weekly rest', () => {
  const everyDay = (from: number, to: number, start = '09:00', end = '17:00') =>
    Array.from({ length: to - from + 1 }, (_, i) =>
      shift(`2026-05-${String(from + i).padStart(2, '0')}`, start, end),
    );
  const check = (duties: Duty[], basis: 'week' | 'fortnight' = 'week', to = '2026-05-10') =>
    weeklyRest(duties, { ...adult, basis, from: '2026-05-04', to });

  test('a day off is enough', () => {
    expect(check(everyDay(4, 9))[0]).toMatchObject({
      longestRestMinutes: 31 * 60,
      met: true,
      metWithDailyRest: true,
    });
  });

  test('seven days in a row is not', () => {
    expect(check([...everyDay(3, 11)])[0]).toMatchObject({ met: false, shortMinutes: 480 });
  });

  test('exactly 24 hours, and a minute less', () => {
    const week = (start: string) => [
      ...everyDay(3, 6),
      shift('2026-05-07', '09:00', '17:00'),
      shift('2026-05-08', start, '23:59'),
      ...everyDay(9, 11),
    ];
    expect(check(week('17:00'))[0]).toMatchObject({ met: true, metWithDailyRest: false });
    expect(check(week('16:59'))[0]).toMatchObject({ met: false, shortMinutes: 1 });
  });

  test('weeks without work are left out', () => expect(check([])).toEqual([]));

  test('over a fortnight, one rest of 48 hours or two of 24 is enough', () => {
    const run = (duties: Duty[]) => check(duties, 'fortnight', '2026-05-17')[0]!.met;
    expect(run([...everyDay(3, 9), ...everyDay(12, 18)])).toBe(true);
    expect(run([...everyDay(3, 6), ...everyDay(8, 13), ...everyDay(15, 18)])).toBe(true);
    expect(run([...everyDay(3, 9), ...everyDay(11, 18)])).toBe(false);
  });

  test('under 18s need 48 hours every week', () => {
    const found = weeklyRest(everyDay(4, 9), {
      ...young,
      basis: 'fortnight',
      from: '2026-05-04',
      to: '2026-05-10',
    });
    expect(found[0]).toMatchObject({ met: false, shortMinutes: 17 * 60 });
  });
});

describe('breaks', () => {
  const found = (end: string, minutes: number, who: typeof adult | typeof young = adult) =>
    breaks([shift('2026-05-04', '09:00', end, { unpaidBreakMinutes: minutes })], who).length;

  test('needed for more than 6 hours, not for exactly 6', () => {
    expect(found('15:00', 0)).toBe(0);
    expect(found('15:01', 0)).toBe(1);
  });
  test('20 minutes is enough, 19 is not', () => {
    expect(found('17:00', 20)).toBe(0);
    expect(found('17:00', 19)).toBe(1);
  });
  test('a paid break counts', () => {
    expect(
      breaks([shift('2026-05-04', '09:00', '17:00', { paidBreakMinutes: 20 })], adult),
    ).toEqual([]);
  });
  test('under 18s: 30 minutes after more than four and a half hours', () => {
    expect(found('13:30', 0, young)).toBe(0);
    expect(found('13:31', 0, young)).toBe(1);
    expect(found('17:00', 29, young)).toBe(1);
    expect(found('17:00', 30, young)).toBe(0);
  });
});

describe('under 18s', () => {
  const kinds = (...duties: Duty[]) =>
    youngWorkerChecks(duties, 'england').map((f) => [f.type, f.date, f.minutes]);
  test('8 hours a day', () => {
    expect(kinds(shift('2026-05-04', '09:00', '17:00'))).toEqual([]);
    expect(kinds(shift('2026-05-04', '09:00', '17:01'))).toEqual([['day', '2026-05-04', 481]]);
  });
  test('40 hours a week, Monday to Sunday, with no averaging', () => {
    const days = [4, 5, 6, 7, 8].map((d) => shift(`2026-05-0${d}`, '09:00', '17:00'));
    expect(kinds(...days)).toEqual([]);
    expect(kinds(...days, shift('2026-05-10', '09:00', '09:01'))).toEqual([
      ['week', '2026-05-04', 2401],
    ]);
    expect(kinds(...days, shift('2026-05-11', '09:00', '09:01'))).toEqual([]);
  });
  test('no work between 10pm and 6am', () => {
    expect(kinds(shift('2026-05-04', '16:00', '22:00'))).toEqual([]);
    expect(kinds(shift('2026-05-04', '16:00', '22:01'))).toEqual([['night', '2026-05-04', 1]]);
  });
});

test('dates the app has no rules for are refused, not guessed', () => {
  const old = [shift('2010-01-04', '09:00', '20:00'), shift('2010-01-05', '06:00', '15:00')];
  for (const check of [dailyRest, longDays, breaks])
    expect(() => check(old, adult)).toThrow(RangeError);
  expect(() => youngWorkerChecks(old, 'england')).toThrow(RangeError);
});

test('a fortnight can meet the daily rest on top with two long rests', () => {
  const days = ['04', '05', '06', '09', '10', '11', '12', '13', '16', '17'];
  const duties = days.map((d) => shift(`2026-05-${d}`, '09:00', '17:00'));
  const [found] = weeklyRest(duties, {
    ...adult,
    basis: 'fortnight',
    from: '2026-05-06',
    to: '2026-05-17',
  });
  expect(found).toMatchObject({
    start: '2026-05-04',
    end: '2026-05-17',
    met: true,
    metWithDailyRest: true,
  });
});
test('on call at home does not break weekly rest or need a break', () => {
  const duties = [
    shift('2026-05-04', '09:00', '17:00'),
    shift('2026-05-05', '09:00', '09:00', { kind: 'on_call_home' }),
  ];
  expect(
    weeklyRest(duties, { ...adult, basis: 'week', from: '2026-05-04', to: '2026-05-10' })[0]?.met,
  ).toBe(true);
  expect(breaks(duties.slice(1), adult)).toEqual([]);
  expect(youngWorkerChecks(duties.slice(1), 'england')).toEqual([]);
});
test('a sleep-in alone does not ask for a break, but being up most of the night does', () => {
  const night = (activeMinutes: number) => [
    shift('2026-05-04', '22:00', '07:00', { kind: 'sleep_in', activeMinutes }),
  ];
  expect(breaks(night(60), adult)).toEqual([]);
  expect(breaks(night(361), adult)).toHaveLength(1);
});
test('a gap in a split shift is a break', () => {
  const split: Duty = { ...shift('2026-05-04', '07:00', '11:00') };
  split.segments = [...split.segments, { kind: 'work', start: '11:20', end: '15:00' }];
  expect(breaks([split], adult)).toEqual([]);
});

describe('cases found by trying real rotas', () => {
  test('two short shifts within 13 hours still leave 11 hours free', () => {
    const early = (end: string) => [
      shift('2026-05-04', '18:00', '20:00'),
      shift('2026-05-05', '05:00', end),
    ];
    expect(dailyRest(early('07:00'), adult)).toEqual([]);
    expect(longDays(early('07:00'), adult)).toEqual([]);
    expect(dailyRest(early('07:01'), adult)[0]?.restMinutes).toBe(540);
  });
  test('a night that ends and another that starts on one date are two working days', () => {
    const nights = [shift('2026-05-04', '00:00', '07:00'), shift('2026-05-04', '22:00', '07:00')];
    expect(dailyRest(nights, adult)).toEqual([]);
    expect(longDays(nights, adult)).toEqual([]);
  });
  test('days off either side of Sunday midnight count as one long rest', () => {
    const lates = ['04', '05', '06', '07', '08', '09'].map((d) =>
      shift(`2026-05-${d}`, '14:00', '22:00'),
    );
    const earlies = ['12', '13', '14', '15', '16', '17'].map((d) =>
      shift(`2026-05-${d}`, '07:00', '15:00'),
    );
    const weeks = weeklyRest([...lates, ...earlies], {
      ...adult,
      basis: 'week',
      from: '2026-05-04',
      to: '2026-05-17',
    });
    expect(weeks.map((w) => [w.met, w.metWithDailyRest])).toEqual([
      [true, true],
      [true, true],
    ]);
  });
});

describe('edges', () => {
  const duty = (...segments: SegmentInput[]): Duty => ({
    id: 'd',
    jobId: 'home',
    date: '2026-05-04',
    segments,
  });

  test('parts that follow straight on are not a break', () => {
    const joined = duty(
      { kind: 'work', start: '07:00', end: '11:00' },
      { kind: 'training', start: '11:00', end: '15:00' },
    );
    expect(breaks([joined], adult)).toEqual([
      { dutyId: 'd', workedMinutes: 480, breakMinutes: 0, neededMinutes: 20 },
    ]);
  });
  test('24 hours plus the daily 11 is exactly enough, a minute less is not', () => {
    const week = (start: string) =>
      weeklyRest(
        [
          ...['04', '05', '06', '07'].map((d) => shift(`2026-05-${d}`, '09:00', '21:00')),
          shift('2026-05-09', start, '21:00'),
          shift('2026-05-10', '09:00', '21:00'),
          shift('2026-05-11', '09:00', '21:00'),
        ],
        { ...adult, basis: 'week', from: '2026-05-04', to: '2026-05-10' },
      )[0]?.metWithDailyRest;
    expect(week('08:00')).toBe(true);
    expect(week('07:59')).toBe(false);
  });
  test('one long rest is not two', () => {
    const days = [
      '04',
      '05',
      '06',
      '07',
      '09',
      '10',
      '11',
      '12',
      '13',
      '14',
      '15',
      '16',
      '17',
      '18',
    ];
    const duties = [
      shift('2026-05-03', '09:00', '17:00'),
      ...days.map((d) => shift(`2026-05-${d}`, '09:00', '17:00')),
    ];
    const [found] = weeklyRest(duties, {
      ...adult,
      basis: 'fortnight',
      from: '2026-05-04',
      to: '2026-05-17',
    });
    expect(found).toMatchObject({ met: false, metWithDailyRest: false });
  });
});

describe('order and boundaries', () => {
  test('shifts can be given in any order', () => {
    const duties = [shift('2026-05-05', '07:00', '15:00'), shift('2026-05-04', '14:00', '22:00')];
    expect(dailyRest(duties, adult)[0]?.restMinutes).toBe(540);
    const week = { ...adult, basis: 'week', from: '2026-05-04', to: '2026-05-10' } as const;
    expect(weeklyRest(duties, week)).toEqual(weeklyRest([...duties].reverse(), week));
  });
  test('only on call that touches the gap is mentioned', () => {
    const duties = [shift('2026-05-04', '14:00', '22:00'), shift('2026-05-05', '07:00', '15:00')];
    const onCall = (date: string, start: string, end: string) =>
      dailyRest([...duties, shift(date, start, end, { kind: 'on_call_home' })], adult)[0]
        ?.onCallAtHome;
    expect(onCall('2026-05-04', '08:00', '22:00')).toBe(false);
    expect(onCall('2026-05-05', '07:00', '20:00')).toBe(false);
    expect(onCall('2026-05-04', '08:00', '22:01')).toBe(true);
  });
  test('exactly 11 hours between shifts on one date makes two working days', () => {
    const duties = [shift('2026-05-04', '00:00', '04:00'), shift('2026-05-04', '15:00', '23:00')];
    expect(longDays(duties, adult)).toEqual([]);
    expect(dailyRest(duties, adult)).toEqual([]);
  });
  test('a week is checked when the range ends on its Monday', () => {
    const duties = [shift('2026-05-11', '09:00', '17:00')];
    expect(
      weeklyRest(duties, { ...adult, basis: 'week', from: '2026-05-04', to: '2026-05-11' }),
    ).toHaveLength(1);
  });
  test('a shift that ends at Sunday midnight belongs to the old week only', () => {
    const duties = [shift('2026-05-10', '16:00', '00:00')];
    const weeks = weeklyRest(duties, {
      ...adult,
      basis: 'week',
      from: '2026-05-04',
      to: '2026-05-17',
    });
    expect(weeks.map((week) => week.start)).toEqual(['2026-05-04']);
  });
});
