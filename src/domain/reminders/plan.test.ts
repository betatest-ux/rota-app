import { toMinute, wallClock } from '../time/london';
import { dueAt, planReminders } from './plan';

const shift = (date: string, time: string) => ({ id: `${date} ${time}`, date, time });
const clockOf = (at: number | null) => at && Object.values(wallClock(at)).join(' ');

it('counts back real time, even when the clocks change', () => {
  const early = shift('2027-01-08', '07:00');
  expect(clockOf(dueAt({ minutesBefore: 90 }, early))).toBe('2027-01-08 05:30');
  // The clocks go forward at 1am, so eight hours before 7am is 10pm, not 11pm.
  const march = shift('2027-03-28', '07:00');
  expect(clockOf(dueAt({ minutesBefore: 480 }, march))).toBe('2027-03-27 22:00');
  const october = shift('2027-10-31', '07:00');
  expect(clockOf(dueAt({ minutesBefore: 480 }, october))).toBe(
    '2027-11-01 00:00'.replace('11-01', '10-31'),
  );
});

it('can be at a clock time, on the day or before', () => {
  const night = shift('2027-01-08', '21:00');
  expect(clockOf(dueAt({ daysBefore: 0, time: '12:00' }, night))).toBe('2027-01-08 12:00');
  expect(clockOf(dueAt({ daysBefore: 1, time: '20:00' }, night))).toBe('2027-01-07 20:00');
});

it('leaves out a reminder that would come after the shift has started', () => {
  expect(dueAt({ daysBefore: 0, time: '12:00' }, shift('2027-01-08', '07:00'))).toBeNull();
  expect(dueAt({ daysBefore: 0, time: '07:00' }, shift('2027-01-08', '07:00'))).toBeNull();
});

it('handles whole days, such as payday', () => {
  const payday = { id: 'pay', date: '2027-01-28', time: null };
  expect(clockOf(dueAt({ daysBefore: 0, time: '09:00' }, payday))).toBe('2027-01-28 09:00');
  expect(dueAt({ minutesBefore: 60 }, payday)).toBeNull();
});

it('keeps the nearest, in order, and says if there are more', () => {
  const now = toMinute('2027-01-08', '06:00');
  const rule = (minutesBefore: number) => ({ lead: { minutesBefore } });
  const moments = [shift('2027-01-09', '07:00'), shift('2027-01-08', '07:00')];
  const rules = [
    { rule: rule(60), moments },
    { rule: rule(30), moments },
  ];
  const all = planReminders({ rules, now, limit: 9 });
  // The one due this very minute has gone.
  expect(all.planned.map(({ at }) => clockOf(at))).toEqual([
    ...['2027-01-08 06:30', '2027-01-09 06:00', '2027-01-09 06:30'],
  ]);
  expect(all.more).toBe(false);
  const some = planReminders({ rules, now, limit: 2 });
  expect(some.planned).toHaveLength(2);
  expect(some.more).toBe(true);
});
