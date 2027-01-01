import { type NewRow, createStore } from '@/db/store';
import { readDays } from '@/services/calendar/days';

import { openTestCalendar } from '../../../tests/support/node-sqlite';

const store = createStore({ sql: openTestCalendar(), now: () => 1 });
const job = (id: string, nation: NewRow<'job'>['nation']): NewRow<'job'> => ({
  ...{ id, name: id, colour: '#000000', nation, hours: 'fixed', payOptions: {}, position: 0 },
});
const shift = (
  id: string,
  jobId: string,
  date: string,
  start: string,
  end: string,
  status: NewRow<'shift'>['status'] = 'planned',
): NewRow<'shift'> => ({
  ...{ id, jobId, date, status, origin: 'manual', segments: [{ kind: 'work', start, end }] },
  userEdited: true,
});
store.change('add', () => {
  store.save('job', job('oak', 'england'));
  store.save('job', job('elm', 'scotland'));
  store.save('shift', shift('late', 'elm', '2027-01-02', '14:00', '22:00'));
  store.save('shift', shift('early', 'oak', '2027-01-02', '07:00', '14:30'));
  store.save('shift', shift('off', 'oak', '2027-01-02', '12:00', '15:00', 'cancelled'));
  store.save('shift', shift('night', 'oak', '2027-01-03', '21:00', '07:00'));
  store.save('shift', shift('after', 'elm', '2027-01-04', '06:45', '10:00'));
  store.save('appointment', {
    ...{ id: 'trip', title: 'Trip', startDate: '2026-12-30', endDate: '2027-01-02' },
    colour: '#000000',
  });
});
const days = readDays(store, '2027-01-01', '2027-01-04');

it('puts everything on its day, earliest first', () => {
  expect(days.map(({ date }) => date)).toEqual([
    ...['2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04'],
  ]);
  expect(days[1]!.shifts.map(({ id }) => id)).toEqual(['early', 'off', 'late']);
  expect(days.map((day) => day.appointments.length)).toEqual([1, 1, 0, 0]);
});

it('finds clashes between jobs and past midnight, but not with a cancelled shift', () => {
  expect(days.map(({ clashes }) => clashes)).toEqual([[], ['early', 'late'], ['night'], ['after']]);
});

it('shows the bank holidays of every country there is a job in', () => {
  expect(days.map(({ holiday }) => holiday)).toEqual([
    ...['New Year’s Day', null, null, expect.stringMatching(/2nd January/)],
  ]);
});
