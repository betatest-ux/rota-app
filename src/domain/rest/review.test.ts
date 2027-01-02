import type { Duty, SegmentInput } from '../shifts/duty';
import { addDays } from '../time/periods';
import {
  type CheckId,
  type CheckSettings,
  reviewAverages,
  reviewShifts,
  usualSettings,
} from './review';

let ids = 0;
const shift = (
  date: string,
  start: string,
  end: string,
  more: Partial<SegmentInput> = {},
): Duty => ({
  ...{ id: `s${++ids}`, jobId: 'j', date, segments: [{ kind: 'work', start, end, ...more }] },
});
const monday = '2027-05-03';
const sunday = '2027-05-09';
const on = (day: number) => addDays(monday, day);
const review = (duties: Duty[], settings: Partial<CheckSettings> = {}, to = sunday) =>
  reviewShifts({
    ...{ duties, nation: 'england', settings: { ...usualSettings, ...settings } },
    ...{ from: monday, to },
  });
const has = (check: CheckId, duties: Duty[], settings?: Partial<CheckSettings>) =>
  review(duties, settings).filter((finding) => finding.check === check);

/** Every limit: just inside it, exactly on it, and just past it. Only the last is worth checking. */
type Case = [
  check: CheckId,
  name: string,
  duties: (past: -1 | 0 | 1) => Duty[],
  settings?: Partial<CheckSettings>,
];
const clock = (minutes: number) =>
  `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
const young = { under18: true };
const cases: Case[] = [
  [
    ...(['daily_rest', '11 hours between shifts'] as const),
    (past) => [shift(on(0), '14:00', '20:00'), shift(on(1), clock(420 - past), '12:00')],
  ],
  [
    ...(['daily_rest', '12 hours for under 18s'] as const),
    (past) => [shift(on(0), '14:00', '20:00'), shift(on(1), clock(480 - past), '12:00')],
    young,
  ],
  [
    ...(['long_day', '13 hours in one go'] as const),
    (past) => [shift(on(0), '07:00', clock(1200 + past))],
  ],
  [
    ...(['break', '20 minutes in more than 6 hours'] as const),
    (past) => [shift(on(0), '07:00', clock(780 + past), { unpaidBreakMinutes: 0 })],
  ],
  [
    ...(['break', 'the 20 minutes'] as const),
    (past) => [shift(on(0), '07:00', '15:00', { unpaidBreakMinutes: 20 - past })],
  ],
  [
    ...(['break', '30 minutes in more than 4.5 hours for under 18s'] as const),
    (past) => [shift(on(0), '07:00', clock(690 + past), { unpaidBreakMinutes: 0 })],
    young,
  ],
  [
    ...(['young_day', '8 hours a day for under 18s'] as const),
    (past) => [shift(on(0), '07:00', clock(900 + past))],
    young,
  ],
  [
    ...(['young_week', '40 hours a week for under 18s'] as const),
    (past) => [
      ...[0, 1, 2, 3].map((day) => shift(on(day), '08:00', '16:00')),
      shift(on(4), '08:00', clock(960 + past)),
    ],
    young,
  ],
  [
    ...(['young_night', 'nights from 10pm for under 18s'] as const),
    (past) => [shift(on(0), '17:00', clock(1320 + past))],
    young,
  ],
  [
    ...(['weekly_limit', 'a limit of your own'] as const),
    (past) => [shift(on(0), '08:00', '18:00'), shift(on(2), '08:00', clock(1080 + past))],
    { weeklyLimit: { label: 'My limit', minutes: 1200 } },
  ],
  [
    ...(['weekly_rest', '48 hours in a week for under 18s'] as const),
    // Free from Wednesday 08:00 until Friday 08:00, and working every other day.
    (past) => [
      ...[0, 1, 2].map((day) => shift(on(day), '06:00', '08:00')),
      shift(on(4), clock(480 - past), '12:00'),
      ...[5, 6].map((day) => shift(on(day), '08:00', '12:00')),
      shift(on(7), '00:00', '04:00'),
    ],
    young,
  ],
  [
    ...(['weekly_rest', '24 hours and the daily rest in a week'] as const),
    // Free from Wednesday 19:00 until Friday 06:00: 35 hours.
    (past) => [
      ...[0, 1, 2].map((day) => shift(on(day), '11:00', '19:00')),
      shift(on(4), clock(360 - past), '14:00'),
      ...[5, 6].map((day) => shift(on(day), '07:00', '15:00')),
      shift(on(7), '01:00', '04:00'),
    ],
  ],
];

describe.each(cases)('%s: %s', (check, _name, duties, settings) => {
  it('has nothing to say just inside the limit, or on it', () => {
    expect(has(check, duties(-1), settings)).toEqual([]);
    expect(has(check, duties(0), settings)).toEqual([]);
  });
  it('points it out one minute past the limit', () => {
    expect(has(check, duties(1), settings)).toHaveLength(1);
  });
  it('can be turned off', () => {
    expect(has(check, duties(1), { ...settings, off: [check] })).toEqual([]);
  });
});

describe('weekly rest', () => {
  const everyDay = (gap: number) =>
    // Every day from 07:00 to 15:00, with one gap of this many minutes from 15:00 on Wednesday.
    [
      ...[0, 1, 2].map((day) => shift(on(day), '07:00', '15:00')),
      shift(on(3), clock(900 + gap - 1440), '20:00'),
      ...[4, 5, 6].map((day) => shift(on(day), '07:00', '15:00')),
      shift(on(7), '03:00', '10:00'),
    ];
  it('says when there was a full day off, but not the daily rest as well', () => {
    expect(has('weekly_rest', everyDay(1440))).toMatchObject([
      { date: sunday, minutes: 1440, onlyWithoutDailyRest: true },
    ]);
    expect(has('weekly_rest', everyDay(1439))).toMatchObject([
      { minutes: 1439, onlyWithoutDailyRest: false },
    ]);
  });
  it('can look at a fortnight instead, and always uses the same fortnights', () => {
    const duties = [
      ...Array.from({ length: 14 }, (_, day) => shift(on(day - 7), '07:00', '15:00')),
      ...Array.from({ length: 4 }, (_, day) => shift(on(day + 11), '07:00', '15:00')),
    ];
    const look = (from: string) =>
      reviewShifts({
        ...{ duties, nation: 'england', from, to: on(20) },
        settings: { ...usualSettings, restBasis: 'fortnight' },
      })
        .filter(({ check }) => check === 'weekly_rest')
        .map(({ date }) => date);
    expect(look(on(-7))).toEqual(look(on(0)));
  });
});

it('only looks at the days asked for, using the shifts around them', () => {
  const before = shift(on(-1), '15:00', '22:00');
  const early = shift(on(0), '07:00', '12:00');
  expect(has('daily_rest', [before, early])).toMatchObject([
    { date: monday, dutyIds: [before.id, early.id], minutes: 540, limitMinutes: 660 },
  ]);
  const week = { ...usualSettings };
  expect(
    reviewShifts({
      ...{ duties: [before, early], nation: 'england', settings: week },
      ...{ from: on(-7), to: on(-1) },
    }).filter(({ check }) => check === 'daily_rest'),
  ).toEqual([]);
});
it('leaves out shifts from before the app has rules', () => {
  const old = [shift('2020-05-04', '07:00', '23:00'), shift('2020-05-05', '07:00', '23:00')];
  expect(
    reviewShifts({
      ...{ duties: old, nation: 'england', settings: usualSettings },
      ...{ from: '2020-05-01', to: '2020-05-31' },
    }),
  ).toEqual([]);
});
it('asks about a break that nobody has entered, instead of saying there was none', () => {
  const unknown = [shift(on(0), '07:00', '15:00')];
  expect(has('break', unknown)).toEqual([]);
  expect(has('break_not_entered', unknown)).toHaveLength(1);
});
it('suggests a sleep-in may be a waking night when more than half was spent working', () => {
  const night = (activeMinutes: number) =>
    has('sleep_in_awake', [shift(on(0), '22:00', '06:00', { kind: 'sleep_in', activeMinutes })]);
  expect(night(240)).toEqual([]);
  expect(night(241)).toMatchObject([{ minutes: 241 }]);
});

describe('averages', () => {
  const end = sunday;
  /** The same shifts every week, for the weeks up to and including the one that ends on `end`. */
  const weeks = (count: number, days: number, to: string, after = 0, from = '08:00') =>
    Array.from({ length: count + after }, (_, week) =>
      Array.from({ length: days }, (_, day) =>
        shift(addDays(end, (week - count + 1) * 7 - 6 + day), from, to),
      ),
    ).flat();
  const look = (
    duties: Duty[],
    settings: Partial<CheckSettings> = {},
    more: Partial<Parameters<typeof reviewAverages>[0]> = {},
  ) =>
    reviewAverages({
      ...{ duties, nation: 'england', settings: { ...usualSettings, ...settings } },
      ...{ periodEnd: end, ahead: 0, excludedDays: new Set<string>() },
      history: { started: '2020-01-01', firstShift: duties[0]?.date ?? null },
      ...more,
    });
  const found = (...args: Parameters<typeof look>) => look(...args)!.findings.map((f) => f.check);

  it('uses 26 weeks for round-the-clock care, 17 for others, or what was agreed', () => {
    expect(look(weeks(30, 4, '20:00'))!.week.weeks).toBe(26);
    expect(look(weeks(30, 4, '20:00'), { roundTheClockCare: false })!.week.weeks).toBe(17);
    expect(look(weeks(30, 4, '20:00'), { agreedWeeks: 52 })!.week.weeks).toBe(52);
  });
  it('points out an average past 48 hours, and not one of exactly 48', () => {
    const exact = weeks(26, 4, '20:00');
    expect(found(exact)).toEqual([]);
    const extra = shift(end, '09:00', '09:01');
    expect(found([...exact, extra])).toEqual(['average_week']);
    expect(found([...exact, extra], { optedOut: true })).toEqual([]);
    expect(found([...exact, extra], { off: ['average_week'] })).toEqual([]);
  });
  it('points out nights that average over 8 hours, which nobody can opt out of', () => {
    // 17 weeks, less a rest day each, is 102 days.
    const nights = weeks(17, 4, '08:00', 0, '20:00');
    const day = { roundTheClockCare: false, optedOut: true };
    expect(found(nights, day)).toEqual([]);
    const extra = shift(end, '12:00', '12:01');
    expect(found([...nights, extra], day)).toEqual(['night_average']);
  });
  it('points out each long night when the work has special hazards', () => {
    const nights = (to: string) => weeks(17, 3, to, 0, '22:00');
    const strain = { specialStrain: true };
    expect(found(nights('06:00'), strain)).toEqual([]);
    expect(new Set(found(nights('06:01'), strain))).toEqual(new Set(['long_night']));
  });

  it('finds the first week to come that would go over', () => {
    const quiet = weeks(26, 3, '20:00');
    const busy = weeks(0, 6, '20:00', 26);
    const { findings, week } = look([...quiet, ...busy], {}, { ahead: 26 })!;
    expect(week.averageMinutes).toBe(3 * 720);
    // 36 hours rising by 36 each week passes 48 x 26 in the ninth.
    expect(findings).toMatchObject([{ check: 'average_week', date: addDays(end, 9 * 7) }]);
  });

  it('stays quiet when the app has too little of the rota to know', () => {
    const duties = weeks(3, 5, '20:00');
    const unknown = { started: null, firstShift: duties[0]!.date };
    expect(look(duties, {}, { history: unknown })).toMatchObject({ covered: false, findings: [] });
    // Somebody new to the job is averaged over the weeks since they started.
    const started = { started: duties[0]!.date, firstShift: duties[0]!.date };
    expect(look(duties, {}, { history: started })).toMatchObject({
      ...{ covered: true, week: { weeks: 3, averageMinutes: 3600 } },
      findings: [{ check: 'average_week' }],
    });
  });
  it('shows no average from a few days, which would look far too high', () => {
    const from = (firstShift: string, started: string | null = null) =>
      look(weeks(4, 5, '20:00'), {}, { history: { started, firstShift } })!;
    // Two long days at the end of a week are not 84 hours a week.
    expect(from(addDays(end, -1))).toMatchObject({ covered: false, enough: false });
    expect(from(addDays(end, 1 - 4 * 7 + 1)).enough).toBe(false);
    expect(from(addDays(end, 1 - 4 * 7)).enough).toBe(true);
    // The law does average over a short time for somebody who has just started.
    expect(from(addDays(end, -1), addDays(end, -1)).enough).toBe(true);
  });
  it('has no average for under 18s, or for dates without rules', () => {
    expect(look([], { under18: true })).toBeNull();
    expect(look([], {}, { periodEnd: '2020-01-05' })).toBeNull();
  });
});
