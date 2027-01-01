import { type NewRow, type Store, createStore } from '@/db/store';

import { openTestCalendar } from '../../../tests/support/node-sqlite';
import { readNotices } from './reminders';

const NOW = Date.parse('2027-01-06T10:00:00Z');
let store: Store;
const save = (id: string, part: Partial<NewRow<'reminder'>> = {}) =>
  store.change('reminder', () =>
    store.save('reminder', {
      ...{ id, kind: 'shift', jobId: null, shiftTypeIds: [], lead: { minutesBefore: 60 } },
      ...{ loud: false, sound: 'phone', enabled: true, ...part },
    }),
  );
const shift = (date: string, start: string, part: Partial<NewRow<'shift'>> = {}) =>
  store.change('shift', () =>
    store.save('shift', {
      ...{ id: date, jobId: 'oak', date, status: 'planned', shiftTypeId: 'early' },
      ...{ segments: [{ kind: 'work', start, end: '23:00' }], origin: 'manual' },
      ...{ userEdited: false, ...part },
    }),
  );
const read = (limit?: number) =>
  readNotices(store, NOW, undefined, limit).map(
    ({ at, title }) => `${new Date(at).toISOString().slice(5, 16)} ${title}`,
  );

beforeEach(() => {
  store = createStore({ sql: openTestCalendar(), now: () => 1 });
  store.change('job', () => {
    store.save('job', {
      ...{ id: 'oak', name: 'Oak House', colour: '#123456', nation: 'england', hours: 'fixed' },
      ...{ position: 0 },
      payOptions: {
        period: { every: 'month', startDay: 1 },
        payday: { date: '2026-12-28', periodStart: '2026-12-01' },
      },
    });
    for (const [position, id] of ['early', 'night'].entries())
      store.save('shift_type', {
        ...{ id, name: id === 'early' ? 'Early' : 'Night', shortCode: 'X', colour: '#123456' },
        ...{ segments: [{ kind: 'work', start: '07:00', end: '15:00' }], position, hidden: false },
      });
  });
});

it('reminds before shifts, with a different time for each type', () => {
  shift('2027-01-07', '07:00');
  shift('2027-01-08', '21:00', { shiftTypeId: 'night' });
  save('early', { shiftTypeIds: ['early'], lead: { minutesBefore: 90 }, loud: true });
  save('night', { shiftTypeIds: ['night'], lead: { daysBefore: 0, time: '14:00' } });
  save('all', { lead: { daysBefore: 1, time: '20:00' } });
  save('off', { enabled: false });
  expect(read()).toEqual([
    ...['01-06T20:00 Early tomorrow', '01-07T05:30 Early today'],
    ...['01-07T20:00 Night tomorrow', '01-08T14:00 Night today'],
  ]);
  expect(readNotices(store, NOW)[1]).toMatchObject({
    ...{ body: '7am to 11pm. Oak House', loud: true, open: { kind: 'shift', id: '2027-01-07' } },
  });
});

it('follows a shift that moves, and forgets one that is off', () => {
  save('hour');
  shift('2027-01-07', '07:00');
  const [before] = readNotices(store, NOW);
  shift('2027-01-07', '08:00');
  const [after] = readNotices(store, NOW);
  expect(after!.at - before!.at).toBe(3_600_000);
  expect(after!.key).not.toBe(before!.key);
  for (const status of ['leave', 'sick', 'cancelled', 'swapped'] as const) {
    shift('2027-01-07', '08:00', { status });
    expect(read()).toEqual([]);
  }
});

it('is an hour before by the clock on the wall when summer time has started', () => {
  save('hour');
  shift('2027-03-27', '07:00');
  shift('2027-03-28', '07:00');
  expect(read()).toEqual(['03-27T06:00 Early today', '03-28T05:00 Early today']);
});

it('reminds about payday, the end of the pay period and appointments', () => {
  save('payday', { kind: 'payday', lead: { daysBefore: 0, time: '09:00' } });
  save('end', { kind: 'pay_end', lead: { daysBefore: 1, time: '18:00' } });
  save('visit', { kind: 'appointment' });
  store.change('appointment', () =>
    store.save('appointment', {
      ...{ id: 'a', title: 'Dentist', startDate: '2027-01-11', endDate: '2027-01-11' },
      ...{ startTime: '09:30', endTime: '10:00', colour: '#000000' },
    }),
  );
  expect(read().slice(0, 4)).toEqual([
    ...['01-11T08:30 Dentist today', '01-28T09:00 Payday today'],
    ...['01-30T18:00 Pay period ends tomorrow', '02-27T18:00 Pay period ends tomorrow'],
  ]);
  expect(readNotices(store, NOW)[1]!.body).toMatch(/^Oak House\. Check your payslip/);
});

it('sets only as many as a phone allows, and asks to be opened before they run out', () => {
  save('hour');
  for (let day = 10; day < 20; day++) shift(`2027-01-${day}`, '07:00');
  expect(read(3)).toEqual([
    ...['01-10T06:00 Early today', '01-11T06:00 Early today', '01-12T06:00 Early today'],
    '01-12T06:01 Open your rota',
  ]);
  expect(read(10)).toHaveLength(10);
});
