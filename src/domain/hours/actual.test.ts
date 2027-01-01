import type { Duty, SegmentInput } from '../shifts/duty';
import { differenceFrom, readHappened, whatHappened } from './actual';
import { countHours } from './count';

const duty = (segments: SegmentInput[], date = '2027-05-04'): Duty => ({
  ...{ id: 'a', jobId: 'j', date, segments },
});
const day: SegmentInput = { kind: 'work', start: '07:00', end: '14:30', unpaidBreakMinutes: 30 };
const sleepIn: SegmentInput = { kind: 'sleep_in', start: '22:30', end: '07:00' };
const counts = (planned: Duty, segments: SegmentInput[]) => countHours({ ...planned, segments });

describe('what really happened', () => {
  it('finishes late', () => {
    expect(whatHappened(duty([day]), { lateMinutes: 45 })).toEqual([{ ...day, end: '15:15' }]);
  });

  it('finishes late past midnight', () => {
    const late: SegmentInput = { kind: 'work', start: '14:00', end: '23:45' };
    expect(whatHappened(duty([late]), { lateMinutes: 30 })[0]!.end).toBe('00:15');
  });

  it('puts a missed break back into working time and paid hours', () => {
    const planned = duty([day]);
    expect(counts(planned, [day])).toMatchObject({ workingMinutes: 420, paidMinutes: 420 });
    const actual = whatHappened(planned, { missedBreak: true });
    expect(counts(planned, actual)).toMatchObject({ workingMinutes: 450, paidMinutes: 450 });
  });

  it('counts time awake in a sleep-in, without lengthening it', () => {
    const planned = duty([sleepIn]);
    const actual = whatHappened(planned, { activeMinutes: 50 });
    expect(counts(planned, actual)).toEqual({
      ...{ workingMinutes: 510, minimumWageMinutes: 50, paidMinutes: 50 },
    });
  });

  it('staying on after a sleep-in is work', () => {
    const planned = duty([sleepIn]);
    const actual = whatHappened(planned, { lateMinutes: 30 });
    expect(actual).toHaveLength(2);
    expect(counts(planned, actual)).toMatchObject({ workingMinutes: 540, paidMinutes: 30 });
  });

  it('staying on after a 24-hour shift adds a part, as one part cannot be that long', () => {
    const planned = duty([{ kind: 'work', start: '08:00', end: '08:00' }]);
    const actual = whatHappened(planned, { lateMinutes: 15 });
    expect(counts(planned, actual).workingMinutes).toBe(1455);
  });

  it.each([10, 30, 60, 90, 120])('adds %i real minutes when the clocks go back', (late) => {
    const planned = duty([{ kind: 'waking_night', start: '21:00', end: '00:45' }], '2026-10-24');
    const actual = whatHappened(planned, { lateMinutes: late });
    expect(counts(planned, actual).workingMinutes).toBe(225 + late);
  });
  it.each([10, 30, 90])('adds %i real minutes when the clocks go forward', (late) => {
    const planned = duty([{ kind: 'waking_night', start: '21:00', end: '00:45' }], '2027-03-27');
    const actual = whatHappened(planned, { lateMinutes: late });
    expect(counts(planned, actual).workingMinutes).toBe(225 + late);
  });
});

describe('planned against worked', () => {
  const planned = duty([day]);
  it('is nothing when it went to plan', () => {
    expect(differenceFrom(planned, null)).toBeNull();
    expect(differenceFrom(planned, [day])).toBeNull();
  });
  it('says what was different', () => {
    const actual = [{ ...day, start: '06:45', end: '14:00', unpaidBreakMinutes: 10 }];
    expect(differenceFrom(planned, actual)).toEqual({
      ...{ earlyStartMinutes: 15, lateMinutes: -30, breakMinutes: -20, activeMinutes: 0 },
      missedBreak: false,
    });
  });

  it('remembers a missed break, even when nobody had said how long the break was', () => {
    const unknown = duty([{ kind: 'work', start: '07:00', end: '14:30' }]);
    const actual = whatHappened(unknown, { missedBreak: true });
    expect(differenceFrom(unknown, actual)).toMatchObject({ missedBreak: true, breakMinutes: 0 });
    expect(readHappened(unknown, actual)).toMatchObject({ missedBreak: true });
  });

  it.each([
    [{ lateMinutes: 45, missedBreak: true, activeMinutes: 0 }, [day]],
    [{ lateMinutes: 15, missedBreak: false, activeMinutes: 40 }, [sleepIn]],
  ])('reads back what was entered: %o', (happened, segments) => {
    const shift = duty(segments);
    expect(readHappened(shift, whatHappened(shift, happened))).toEqual(happened);
  });
  it('knows when the quick entries cannot say what happened', () => {
    expect(readHappened(planned, null)).toEqual({});
    expect(readHappened(planned, [{ ...day, start: '08:00' }])).toBeNull();
  });
});
