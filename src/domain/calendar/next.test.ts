import { toMinute } from '../time/london';
import { nextShift } from './next';
import { starters } from './starter';
import { resolveDuty } from '../shifts/duty';

const shift = (id: string, date: string, start: string, end: string) => ({
  id,
  jobId: 'j',
  date,
  segments: [{ kind: 'work' as const, start, end }],
});
const night = shift('night', '2027-01-10', '21:00', '07:00');
const late = shift('late', '2027-01-11', '14:00', '22:00');

test('finds the shift being worked, then the next one', () => {
  const at = (date: string, time: string) => nextShift([late, night], toMinute(date, time));
  expect(at('2027-01-10', '12:00')).toMatchObject({ shift: { id: 'night' }, started: false });
  expect(at('2027-01-11', '03:00')).toMatchObject({ shift: { id: 'night' }, started: true });
  expect(at('2027-01-11', '07:00')).toMatchObject({ shift: { id: 'late' }, started: false });
  expect(at('2027-01-11', '22:00')).toBeNull();
});

test('every starter shift type can be worked, and names are not repeated', () => {
  for (const { segments } of starters) {
    expect(() => resolveDuty({ id: '', jobId: '', date: '2027-01-10', segments })).not.toThrow();
  }
  expect(new Set(starters.map(({ id }) => id)).size).toBe(starters.length);
});
