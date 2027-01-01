import { type NewRow, type Store, createStore } from '@/db/store';
import type { CalendarPort, PhoneEvent } from '@/services/phone/types';

import { openTestCalendar } from '../../../tests/support/node-sqlite';
import { eventsByDay, isSame, removeShifts, syncShifts } from './sync';

const NOW = Date.parse('2027-01-06T10:00:00Z');
const calendar = { id: '7', title: 'Family', account: 'me' };
const event = (part: Partial<PhoneEvent>): PhoneEvent => ({
  ...{ id: 'x', title: 'Swimming', notes: '', days: null, colour: '#000000' },
  ...{ start: Date.parse('2027-01-08T10:00:00Z'), end: Date.parse('2027-01-08T11:00:00Z') },
  ...part,
});

let store: Store;
let events: PhoneEvent[];
let done: string[];
const missing = async () => {
  throw new Error('Not needed');
};
const port: CalendarPort = {
  ...{ allowed: missing, ask: missing, list: missing },
  events: async (_, from, to) => events.filter(({ start, end }) => end > from && start < to),
  add: async (_, added) => {
    done.push('add');
    events.push(event({ ...added, id: `e${events.length}-${done.length}` }));
  },
  change: async (_, id, changed) => {
    done.push('change');
    events = events.map((each) => (each.id === id ? { ...each, ...changed } : each));
  },
  remove: async (_, id) => {
    done.push('remove');
    events = events.filter((each) => each.id !== id);
  },
};
const shift = (date: string, start: string, part: Partial<NewRow<'shift'>> = {}) =>
  store.change('shift', () =>
    store.save('shift', {
      ...{ id: `oak-pattern:${date}`, jobId: 'oak', date, status: 'planned' },
      ...{ segments: [{ kind: 'work', start, end: '15:00' }], origin: 'manual' },
      ...{ userEdited: false, note: 'Ask Sam about keys', ...part },
    }),
  );
const sync = async (shownAs: 'work' | 'name' = 'work', now = NOW) => {
  done = [];
  await syncShifts(store, port, { share: { calendar, shownAs }, now });
  return done;
};
const seen = () =>
  events.map(({ title, start }) => `${title} ${new Date(start).toISOString().slice(0, 16)}`);

beforeEach(() => {
  store = createStore({ sql: openTestCalendar(), now: () => 1 });
  events = [event({ id: 'swim' })];
  store.change('job', () =>
    store.save('job', {
      ...{ id: 'oak', name: 'Oak House', colour: '#123456', nation: 'england', hours: 'fixed' },
      ...{ position: 0, payOptions: {} },
    }),
  );
});

it('adds shifts as "Work", and never anything private', async () => {
  shift('2027-01-08', '07:00');
  expect(await sync()).toEqual(['add']);
  expect(seen()).toEqual(['Swimming 2027-01-08T10:00', 'Work 2027-01-08T07:00']);
  expect(JSON.stringify(events)).not.toMatch(/Sam|Oak House/);
});

it('changes its own events instead of adding them again', async () => {
  shift('2027-01-08', '07:00');
  await sync();
  expect(await sync()).toEqual([]);
  shift('2027-01-08', '08:00');
  expect(await sync()).toEqual(['change']);
  expect(await sync('name')).toEqual(['change']);
  expect(seen()).toEqual(['Swimming 2027-01-08T10:00', 'Shift 2027-01-08T08:00']);
  shift('2027-01-08', '08:00', { status: 'leave' });
  expect(await sync()).toEqual(['remove']);
  expect(seen()).toEqual(['Swimming 2027-01-08T10:00']);
});

it('tidies up a shift that is there twice', async () => {
  shift('2027-01-08', '07:00');
  await sync();
  events.push({ ...events[1]!, id: 'copy' });
  expect(await sync()).toEqual(['remove']);
  expect(events.map(({ id }) => id)).toContain('swim');
});

it('leaves the past alone', async () => {
  shift('2027-01-08', '07:00');
  await sync();
  expect(await sync('name', NOW + 60 * 86_400_000)).toEqual([]);
});

it('can take its own events out again', async () => {
  shift('2027-01-08', '07:00');
  shift('2027-06-08', '07:00');
  await sync();
  await removeShifts(port, calendar, NOW);
  expect(seen()).toEqual(['Swimming 2027-01-08T10:00']);
});

it('does not mistake another calendar for the chosen one', () => {
  expect(isSame(calendar, { ...calendar })).toBe(true);
  expect(isSame(calendar, { ...calendar, account: 'somebody else' })).toBe(false);
});

it('shows other events on each of their days', async () => {
  shift('2027-01-08', '07:00');
  await sync();
  events.push(
    event({
      ...{ id: 'party', title: 'Party', start: Date.parse('2027-01-09T20:00:00Z') },
      end: Date.parse('2027-01-10T01:00:00Z'),
    }),
    event({ id: 'late', title: 'Film', end: Date.parse('2027-01-09T00:00:00Z') }),
    event({ id: 'trip', title: 'Trip', days: { first: '2027-01-10', last: '2027-01-11' } }),
  );
  const days = Object.fromEntries(
    [...eventsByDay(events)].map(([date, list]) => [
      date,
      list.map(({ title, times }) => `${title} ${times ?? 'all day'}`),
    ]),
  );
  expect(days).toEqual({
    '2027-01-08': ['Swimming 10:00 to 11:00', 'Film 10:00 to 00:00'],
    '2027-01-09': ['Party 20:00 to 24:00'],
    '2027-01-10': ['Trip all day', 'Party 00:00 to 01:00'],
    '2027-01-11': ['Trip all day'],
  });
});
