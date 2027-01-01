import * as fc from 'fast-check';

import { clockChange, toMinute, wallClock } from '../time/london';
import {
  clockQuestions,
  findClashes,
  findClashesQuickly,
  resolveDuty,
  type Duty,
  type SegmentInput,
} from './duty';

const duty = (date: string, segments: SegmentInput[], id = date): Duty => ({
  id,
  jobId: 'home',
  date,
  segments,
});

test('parts follow each other across midnight', () => {
  const resolved = resolveDuty(
    duty('2026-05-04', [
      { kind: 'work', start: '14:00', end: '22:30' },
      { kind: 'sleep_in', start: '22:30', end: '07:00' },
      { kind: 'work', start: '07:00', end: '14:30' },
    ]),
  );
  expect(resolved.segments.map((s) => s.minutes)).toEqual([510, 510, 450]);
  expect(wallClock(resolved.end)).toEqual({ date: '2026-05-05', time: '14:30' });
});

test('a split shift keeps its gap', () => {
  const { segments, start, end } = resolveDuty(
    duty('2026-05-04', [
      { kind: 'work', start: '07:00', end: '11:00' },
      { kind: 'work', start: '17:00', end: '21:00' },
    ]),
  );
  expect(end - start).toBe(840);
  expect(segments[0]!.minutes + segments[1]!.minutes).toBe(480);
});

test('a part starting after midnight lands on the next day', () => {
  const { segments } = resolveDuty(
    duty('2026-05-04', [
      { kind: 'work', start: '18:00', end: '23:00' },
      { kind: 'work', start: '01:00', end: '03:00' },
    ]),
  );
  expect(wallClock(segments[1]!.start)).toEqual({ date: '2026-05-05', time: '01:00' });
});

describe('the hour the clocks change', () => {
  test('is spotted, so the app can ask', () => {
    expect(clockChange('2027-10-31', '01:30')).toBe('repeated');
    expect(clockChange('2027-03-28', '01:30')).toBe('skipped');
    expect(clockChange('2027-03-28', '02:30')).toBeNull();
  });

  test('a repeated time can mean either hour', () => {
    const at = (endHour?: 'earlier' | 'later') =>
      resolveDuty(duty('2027-10-30', [{ kind: 'work', start: '21:00', end: '01:30', endHour }]))
        .segments[0]!.minutes;
    expect(at()).toBe(270);
    expect(at('earlier')).toBe(270);
    expect(at('later')).toBe(330);
  });

  test('parts that meet inside the repeated hour stay together', () => {
    const { segments } = resolveDuty(
      duty('2027-10-30', [
        { kind: 'work', start: '21:00', end: '01:30', endHour: 'later' },
        { kind: 'work', start: '01:30', end: '07:00' },
      ]),
    );
    expect(segments.map((s) => s.minutes)).toEqual([330, 330]);
  });

  test('a shift that starts in the second hour can end in it', () => {
    const { segments } = resolveDuty(
      duty('2027-10-31', [{ kind: 'work', start: '01:30', startHour: 'later', end: '01:45' }]),
    );
    expect(segments[0]!.minutes).toBe(15);
  });

  test('a shift that cannot exist is refused', () => {
    const impossible = duty('2027-10-31', [
      { kind: 'work', start: '01:30', startHour: 'later', end: '01:45', endHour: 'earlier' },
    ]);
    expect(() => resolveDuty(impossible)).toThrow(RangeError);
  });
});

test.each<[string, SegmentInput[]]>([
  ['no parts', []],
  ['a time that is not a time', [{ kind: 'work', start: '25:00', end: '07:00' }]],
  [
    'a break longer than the shift',
    [{ kind: 'work', start: '09:00', end: '10:00', unpaidBreakMinutes: 61 }],
  ],
  ['a negative break', [{ kind: 'work', start: '09:00', end: '10:00', unpaidBreakMinutes: -1 }]],
  ['part minutes', [{ kind: 'work', start: '09:00', end: '10:00', paidBreakMinutes: 1.5 }]],
  [
    'more time awake than asleep in',
    [{ kind: 'sleep_in', start: '22:00', end: '23:00', activeMinutes: 61 }],
  ],
])('refuses %s', (_name, segments) => {
  expect(() => resolveDuty(duty('2026-05-04', segments))).toThrow(RangeError);
});

test('a part can start in the second of the repeated hours without being told', () => {
  const { segments } = resolveDuty(
    duty('2027-10-31', [
      { kind: 'work', start: '00:30', end: '01:50', endHour: 'later' },
      { kind: 'work', start: '01:55', end: '03:00' },
    ]),
  );
  expect(segments.map((s) => s.minutes)).toEqual([140, 65]);
});

test('refuses a date written another way', () => {
  expect(() =>
    resolveDuty(duty('4 May 2026', [{ kind: 'work', start: '09:00', end: '10:00' }])),
  ).toThrow(RangeError);
});

test('refuses a date that is not a date', () => {
  expect(() =>
    resolveDuty(duty('2026-02-30', [{ kind: 'work', start: '09:00', end: '10:00' }])),
  ).toThrow(RangeError);
});

const time = fc
  .integer({ min: 0, max: 1439 })
  .map((m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
const date = fc
  .integer({ min: 0, max: 4000 })
  .map((d) => new Date(Date.UTC(2024, 0, 1 + d)).toISOString().slice(0, 10));

test('joined-up parts always add up to the whole duty', () => {
  fc.assert(
    fc.property(date, fc.uniqueArray(time, { minLength: 2, maxLength: 5 }), (day, times) => {
      const segments = times
        .slice(1)
        .map((end, i): SegmentInput => ({ kind: 'work', start: times[i]!, end }));
      const resolved = resolveDuty(duty(day, segments));
      const sum = resolved.segments.reduce((total, s) => total + s.minutes, 0);
      expect(sum).toBe(resolved.end - resolved.start);
    }),
  );
});

test('clock time and exact time agree in both directions', () => {
  fc.assert(
    fc.property(date, time, (day, at) => {
      fc.pre(clockChange(day, at) === null);
      expect(wallClock(toMinute(day, at))).toEqual({ date: day, time: at });
    }),
  );
});

test('clashes are found across jobs, and shifts that only touch do not clash', () => {
  const a = duty('2026-05-04', [{ kind: 'work', start: '08:00', end: '16:00' }], 'a');
  const touches = duty('2026-05-04', [{ kind: 'work', start: '16:00', end: '20:00' }], 'b');
  const overlaps = {
    ...duty('2026-05-04', [{ kind: 'work', start: '15:00', end: '17:00' }], 'c'),
    jobId: 'other',
  };
  expect(findClashes([a, touches])).toEqual([]);
  expect(findClashes([overlaps, touches, a])).toEqual([
    { first: 'a', second: 'c', minutes: 60 },
    { first: 'c', second: 'b', minutes: 60 },
  ]);
});

describe('lengths at the limits', () => {
  const minutes = (
    segment: Partial<SegmentInput> & Pick<SegmentInput, 'start' | 'end'>,
    date = '2026-05-04',
  ) => resolveDuty(duty(date, [{ kind: 'work', ...segment }])).segments[0]!;

  test('the same start and end is a 24-hour duty', () => {
    expect(minutes({ start: '08:00', end: '08:00' })).toMatchObject({
      minutes: 1440,
      clockMinutes: 1440,
    });
  });
  test('the clock-face length ignores clock changes', () => {
    expect(minutes({ start: '21:15', end: '07:45' }, '2027-10-30')).toMatchObject({
      minutes: 690,
      clockMinutes: 630,
    });
  });
  test('a break can fill the shift, but paid and unpaid together cannot go over', () => {
    const shift = { start: '09:00', end: '10:00' };
    expect(minutes({ ...shift, unpaidBreakMinutes: 60 }).minutes).toBe(60);
    expect(() => minutes({ ...shift, unpaidBreakMinutes: 40, paidBreakMinutes: 21 })).toThrow(
      RangeError,
    );
  });
  test('a shift can start and end inside the repeated hour', () => {
    expect(minutes({ start: '01:50', end: '01:10', endHour: 'later' }, '2027-10-31').minutes).toBe(
      20,
    );
    expect(minutes({ start: '01:50', end: '01:10' }, '2027-10-31').minutes).toBe(1460);
  });
  test('a date and a time must both be written properly', () => {
    expect(() => minutes({ start: '9:00', end: '10:00' })).toThrow(/Not a date and time/);
    expect(() => minutes({ start: '09:00', end: '10:00' }, '2026-5-4')).toThrow(
      /Not a date and time/,
    );
  });
});

test('the quick clash check always agrees with the full one, clock changes included', () => {
  const time = fc
    .integer({ min: 0, max: 95 })
    .map((n) => `${String(n >> 2).padStart(2, '0')}:${String((n % 4) * 15).padStart(2, '0')}`);
  const part = fc.record({ kind: fc.constant('work' as const), start: time, end: time });
  const some = fc.record({
    month: fc.constantFrom('2027-10-', '2027-03-'),
    shifts: fc.array(
      fc.tuple(fc.integer({ min: 24, max: 31 }), fc.array(part, { minLength: 1, maxLength: 3 })),
      { maxLength: 8 },
    ),
  });
  fc.assert(
    fc.property(some, ({ month, shifts }) => {
      const duties = shifts
        .map(([day, parts], i) => duty(`${month}${day}`, parts, String(i)))
        .filter((each) => {
          try {
            return resolveDuty(each);
          } catch {
            return false;
          }
        });
      const sorted = (clashes: object[]) => clashes.map((clash) => JSON.stringify(clash)).sort();
      expect(sorted(findClashesQuickly(duties))).toEqual(sorted(findClashes(duties)));
    }),
    { numRuns: 1000 },
  );
});

test('the quick clash check allows for a part pushed to the next day by the March change', () => {
  // 01:15 does not exist on 28 March, so that part ends at 02:15, and 02:00 is then a day later.
  const long = duty(
    '2027-03-27',
    [
      { kind: 'work', start: '01:15', end: '01:15' },
      { kind: 'work', start: '02:00', end: '02:15' },
      { kind: 'work', start: '00:00', end: '00:15' },
    ],
    'long',
  );
  const next = duty('2027-03-30', [{ kind: 'work', start: '00:00', end: '00:00' }], 'next');
  expect(findClashes([long, next])).toHaveLength(1);
  expect(findClashesQuickly([long, next])).toEqual(findClashes([long, next]));
});

test('only asks about times the clocks show twice, or skip', () => {
  const ask = (date: string, ...parts: [string, string][]) =>
    clockQuestions(
      duty(
        date,
        parts.map(([start, end]) => ({ kind: 'work', start, end })),
      ),
    ).map(({ part, edge, kind }) => `${part} ${edge} ${kind}`);
  expect(ask('2027-10-30', ['21:00', '07:00'])).toEqual([]);
  expect(ask('2027-10-30', ['21:00', '01:30'], ['01:30', '07:00'])).toEqual(['0 end repeated']);
  expect(ask('2027-10-31', ['01:00', '07:00'])).toEqual(['0 start repeated']);
  expect(ask('2027-03-28', ['01:30', '07:00'])).toEqual(['0 start skipped']);
});
