import type { Duty, SegmentInput } from '../shifts/duty';
import { averageWeek, nightWork } from './averages';

const addDays = (date: string, days: number) =>
  new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);
const run = (
  from: string,
  days: number,
  works: (day: number) => boolean,
  segment: SegmentInput,
  id = 'a',
): Duty[] =>
  Array.from({ length: days }, (_, i) => i)
    .filter(works)
    .map((i) => ({ id: `${id}${i}`, jobId: 'home', date: addDays(from, i), segments: [segment] }));
const twelve: SegmentInput = { kind: 'work', start: '08:00', end: '20:00' };
const start = '2026-01-05';
const weekdays = (count: number) => (day: number) => day % 7 < count;

describe('48-hour average', () => {
  const check = (duties: Duty[], more: Partial<Parameters<typeof averageWeek>[0]> = {}) =>
    averageWeek({ duties, nation: 'england', periodEnd: addDays(start, 7 * 17 - 1), ...more });

  test('exactly 48 is within the limit, and a minute more is not', () => {
    const duties = run(start, 119, weekdays(4), twelve);
    expect(check(duties)).toMatchObject({
      weeks: 17,
      averageMinutes: 2880,
      over: false,
      complete: true,
    });
    const extra: Duty = {
      id: 'x',
      jobId: 'b',
      date: addDays(start, 5),
      segments: [{ kind: 'work', start: '09:00', end: '09:01' }],
    };
    expect(check([...duties, extra]).over).toBe(true);
  });

  test('a single long week is fine when the average is not', () => {
    expect(check(run(start, 7, () => true, twelve)).over).toBe(false);
  });

  test('care homes and other round-the-clock care use 26 weeks', () => {
    const end = addDays(start, 7 * 26 - 1);
    const found = averageWeek({
      duties: run(start, 182, weekdays(4), twelve),
      nation: 'england',
      periodEnd: end,
      roundTheClockCare: true,
    });
    expect(found).toMatchObject({ weeks: 26, periodStart: start, averageMinutes: 2880 });
  });

  test('an agreed period is used, up to 52 weeks', () => {
    const agreed = (agreedWeeks: number) => check([], { agreedWeeks }).weeks;
    expect(agreed(40)).toBe(40);
    expect(() => agreed(53)).toThrow(RangeError);
  });

  test('a new starter is averaged from their first day', () => {
    const joined = addDays(start, 7 * 15);
    const duties = run(joined, 14, weekdays(5), twelve);
    expect(check(duties, { employmentStart: joined })).toMatchObject({
      weeks: 2,
      averageMinutes: 3600,
      over: true,
    });
  });

  test('days of leave are replaced by the next days worked', () => {
    const excludedDays = new Set([7, 8, 9, 10, 11, 12, 13].map((d) => addDays(start, d)));
    const all = run(start, 7 * 21, weekdays(4), twelve).filter((d) => !excludedDays.has(d.date));
    expect(check(all, { excludedDays })).toMatchObject({
      excludedDays: 7,
      averageMinutes: Math.round(((16 * 4 + 7) * 720) / 17),
      complete: true,
    });
  });

  test('says when later shifts are not known yet', () => {
    const excludedDays = new Set([addDays(start, 8)]);
    expect(check(run(start, 119, weekdays(4), twelve), { excludedDays }).complete).toBe(false);
  });

  test('a sleep-in counts in full', () => {
    const sleepIn: SegmentInput = { kind: 'sleep_in', start: '22:00', end: '07:00' };
    expect(check(run(start, 119, weekdays(1), sleepIn)).averageMinutes).toBe(540);
  });

  test('an unknown date is refused', () => {
    expect(() => check([], { periodEnd: '2010-01-01' })).toThrow(RangeError);
  });
});

describe('night work', () => {
  const night: SegmentInput = { kind: 'waking_night', start: '20:00', end: '08:00' };
  const check = (duties: Duty[], more: Partial<Parameters<typeof nightWork>[0]> = {}) =>
    nightWork({
      duties,
      nation: 'england',
      periodStart: start,
      periodEnd: addDays(start, 118),
      ...more,
    });

  test('most shifts with 3 hours at night makes a night worker', () => {
    const until = (end: string) =>
      check(run(start, 119, weekdays(3), { kind: 'work', start: '14:00', end })).nightWorker;
    expect(until('01:59')).toBe(false);
    expect(until('02:00')).toBe(true);
    const half = [
      ...run(start, 119, weekdays(2), night),
      ...run(start, 119, (d) => d % 7 === 4 || d % 7 === 5, twelve, 'b'),
    ];
    expect(check(half).nightWorker).toBe(false);
  });

  test('four 12-hour nights a week averages exactly 8 hours', () => {
    const duties = run(start, 119, weekdays(4), night);
    expect(check(duties)).toMatchObject({ nightWorker: true, averageMinutes: 480, over: false });
    const extra: Duty = {
      id: 'x',
      jobId: 'b',
      date: addDays(start, 5),
      segments: [{ kind: 'work', start: '09:00', end: '09:17' }],
    };
    expect(check([...duties, extra]).over).toBe(true);
  });

  test('care homes are an exception, with rest owed instead', () => {
    expect(check([], { roundTheClockCare: true }).exceptionMayApply).toBe(true);
    expect(check([])).toMatchObject({
      nightWorker: false,
      averageMinutes: 0,
      over: false,
      exceptionMayApply: false,
    });
  });

  test('work with special strain: no more than 8 hours in any 24', () => {
    const found = (end: string, strain = true) =>
      check(
        run(start, 1, () => true, { kind: 'waking_night', start: '22:00', end }),
        { specialStrain: strain },
      ).longNights;
    expect(found('06:00')).toEqual([]);
    expect(found('06:01')).toEqual([{ dutyId: 'a0', minutes: 481 }]);
    expect(found('06:01', false)).toEqual([]);
  });

  test('an unknown date is refused', () => {
    expect(() => check([], { periodStart: '2010-01-01', periodEnd: '2010-02-01' })).toThrow(
      RangeError,
    );
  });
});

describe('edges of the period', () => {
  const end = addDays(start, 118);
  const one = (date: string): Duty => ({ id: date, jobId: 'a', date, segments: [twelve] });
  const average = (duties: Duty[], excludedDays?: ReadonlySet<string>) =>
    averageWeek({ duties, nation: 'england', periodEnd: end, excludedDays }).averageMinutes;

  test('the first and last days count, the days either side do not', () => {
    expect(average([one(start), one(end)])).toBe(Math.round(1440 / 17));
    expect(average([one(addDays(start, -1)), one(addDays(end, 1))])).toBe(0);
  });
  test('the last day of the period cannot also stand in for a day of leave', () => {
    expect(average([one(end), one(addDays(end, 1))], new Set([addDays(end, -1)]))).toBe(
      Math.round(1440 / 17),
    );
  });
  test('a job that started on the first day changes nothing', () => {
    expect(
      averageWeek({ duties: [], nation: 'england', periodEnd: end, employmentStart: start }).weeks,
    ).toBe(17);
    expect(
      averageWeek({ duties: [], nation: 'england', periodEnd: end, employmentStart: end }).weeks,
    ).toBeCloseTo(1 / 7);
  });
  test.each([0, 1.5, 53])('%s weeks cannot be an averaging period', (agreedWeeks) => {
    expect(() =>
      averageWeek({ duties: [], nation: 'england', periodEnd: end, agreedWeeks }),
    ).toThrow(RangeError);
  });
  test('night work outside the period is left out', () => {
    const night = (date: string): Duty => ({
      id: date,
      jobId: 'a',
      date,
      segments: [{ kind: 'waking_night', start: '20:00', end: '08:00' }],
    });
    const check = (duties: Duty[]) =>
      nightWork({ duties, nation: 'england', periodStart: start, periodEnd: end });
    expect(check([night(addDays(start, -1)), night(addDays(end, 1))])).toMatchObject({
      nightWorker: false,
      averageMinutes: 0,
    });
    expect(check([night(start), night(end)]).averageMinutes).toBe(Math.round(1440 / 102));
  });
});

describe('more edges of the period', () => {
  const end = addDays(start, 118);
  const hours = (date: string, endTime: string): Duty => ({
    id: date,
    jobId: 'a',
    date,
    segments: [{ kind: 'work', start: '08:00', end: endTime }],
  });
  const check = (more: Partial<Parameters<typeof averageWeek>[0]>) =>
    averageWeek({ duties: [], nation: 'england', periodEnd: end, ...more });

  test('leave is replaced by work after the period, not on its last day', () => {
    const duties = [hours(end, '10:00'), hours(addDays(end, 1), '18:00')];
    expect(check({ duties, excludedDays: new Set([addDays(end, -1)]) }).averageMinutes).toBe(
      Math.round(720 / 17),
    );
  });
  test('leave on the first and last days counts, and outside the period does not', () => {
    const days = (...dates: string[]) => check({ excludedDays: new Set(dates) }).excludedDays;
    expect(days(start, end)).toBe(2);
    expect(days(addDays(start, -1), addDays(end, 1))).toBe(0);
  });
  test('1 and 52 weeks are allowed', () => {
    expect(check({ agreedWeeks: 1 }).weeks).toBe(1);
    expect(check({ agreedWeeks: 52 }).weeks).toBe(52);
  });
  test('a job that starts after the period does not shorten it', () => {
    expect(check({ employmentStart: addDays(end, 1) }).weeks).toBe(17);
  });
  test('a job from long ago does not lengthen it', () => {
    expect(check({ employmentStart: '2020-01-01' }).weeks).toBe(17);
  });
});
