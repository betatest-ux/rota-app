import type { Duty, SegmentInput } from '../shifts/duty';
import { countHours, sleepInMostlyAwake, workingMinutesByDay } from './count';

const duty = (...segments: SegmentInput[]): Duty => ({
  id: 'd',
  jobId: 'home',
  date: '2026-05-04',
  segments,
});
const counts = (segment: SegmentInput, options?: Parameters<typeof countHours>[1]) => {
  const { workingMinutes, minimumWageMinutes, paidMinutes } = countHours(duty(segment), options);
  return [workingMinutes, minimumWageMinutes, paidMinutes];
};
const night = { start: '22:00', end: '07:00' };

test.each<[string, SegmentInput, number[]]>([
  ['work', { kind: 'work', start: '09:00', end: '17:00' }, [480, 480, 480]],
  [
    'an unpaid break',
    { kind: 'work', start: '09:00', end: '17:00', unpaidBreakMinutes: 30 },
    [450, 450, 450],
  ],
  [
    'a paid break is paid, but is not working time',
    { kind: 'work', start: '09:00', end: '17:00', paidBreakMinutes: 30 },
    [450, 450, 480],
  ],
  ['a waking night', { kind: 'waking_night', ...night }, [540, 540, 540]],
  ['a sleep-in', { kind: 'sleep_in', ...night }, [540, 0, 0]],
  ['a sleep-in, woken', { kind: 'sleep_in', ...night, activeMinutes: 90 }, [540, 90, 90]],
  ['on call at home', { kind: 'on_call_home', ...night }, [0, 0, 0]],
  ['called out from home', { kind: 'on_call_home', ...night, activeMinutes: 60 }, [60, 60, 60]],
  ['on call at work', { kind: 'on_call_site', ...night }, [540, 540, 540]],
  [
    'unpaid training still counts as hours',
    { kind: 'training', start: '09:00', end: '12:00', paid: false },
    [180, 180, 0],
  ],
  [
    'travel between sites',
    { kind: 'travel_between_sites', start: '09:00', end: '09:40' },
    [40, 40, 40],
  ],
])('%s', (_name, segment, expected) => expect(counts(segment)).toEqual(expected));

test('without somewhere suitable to sleep, the whole sleep-in counts for the minimum wage', () => {
  expect(counts({ kind: 'sleep_in', ...night }, { suitableSleepingFacilities: false })).toEqual([
    540, 540, 0,
  ]);
});

test('an employer can pay awake time as part of the flat amount', () => {
  expect(
    counts({ kind: 'sleep_in', ...night, activeMinutes: 90 }, { hourly: { sleep_in: 'none' } }),
  ).toEqual([540, 90, 0]);
});

test('a sleep-in spent mostly awake is worth a note', () => {
  const awake = (activeMinutes: number) =>
    sleepInMostlyAwake(duty({ kind: 'sleep_in', ...night, activeMinutes }));
  expect(awake(270)).toBe(false);
  expect(awake(271)).toBe(true);
  expect(sleepInMostlyAwake(duty({ kind: 'work', ...night }))).toBe(false);
});

test('hours are split at midnight and always add up', () => {
  const days = workingMinutesByDay([
    { ...duty({ kind: 'waking_night', ...night, unpaidBreakMinutes: 25 }) },
    { ...duty({ kind: 'on_call_home', start: '08:00', end: '09:00' }), id: 'e' },
  ]);
  expect([...days.keys()]).toEqual(['2026-05-04', '2026-05-05']);
  expect(days.get('2026-05-04')! + days.get('2026-05-05')!).toBe(515);
});

test('a night is split at midnight in the right proportion', () => {
  expect([...workingMinutesByDay([duty({ kind: 'waking_night', ...night })]).values()]).toEqual([
    120, 420,
  ]);
});
