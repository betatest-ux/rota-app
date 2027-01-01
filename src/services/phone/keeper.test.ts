import type { Sql } from '@/db/sql';
import { type Store, createStore } from '@/db/store';
import { resolveDuty } from '@/domain/shifts/duty';

import { openTestCalendar } from '../../../tests/support/node-sqlite';
import { createKeeper } from './keeper';
import type { ListedCalendar, Phone, PhoneEvent } from './types';

const NOW = Date.parse('2027-01-06T10:00:00Z');
const family = { id: '1', title: 'Family', account: 'me', colour: '#000000', canChange: true };
const rota = { ...family, id: '2', title: 'My rota' };

let store: Store;
let sql: Sql;
let allowed: boolean;
let list: ListedCalendar[];
let events: Map<string, PhoneEvent[]>;
let problems: number;

const phone = {
  notices: { waiting: async () => [], set: async () => undefined, cancel: async () => undefined },
  alarms: async () => null,
  idFor: async (key: string) => key,
  showWidgets: () => {
    problems++;
    throw new Error('A widget that fails must not stop the rest');
  },
  calendars: {
    allowed: async () => allowed,
    list: async () => list,
    events: async (id: string) => [...(events.get(id) ?? [])],
    add: async (id: string, event: object) => {
      // A phone is slow, which is when two updates at once could both add a shift.
      await new Promise((resolve) => setTimeout(resolve, 5));
      const all = events.get(id) ?? [];
      const added = { id: `${id}-${all.length}`, days: null, colour: '', ...event } as PhoneEvent;
      events.set(id, [...all, added]);
    },
    change: async () => undefined,
    remove: async (id: string, event: string) =>
      void events.set(
        id,
        events.get(id)!.filter((each) => each.id !== event),
      ),
  },
} as unknown as Phone;
const keep = () => createKeeper({ store, sql, now: () => NOW, phone });

beforeEach(() => {
  sql = openTestCalendar();
  store = createStore({ sql, now: () => 1 });
  [allowed, list, events, problems] = [true, [family, rota], new Map(), 0];
  store.change('job', () => {
    store.save('job', {
      ...{ id: 'oak', name: 'Oak House', colour: '#123456', nation: 'england', hours: 'fixed' },
      ...{ position: 0, payOptions: {} },
    });
    store.save('shift', {
      ...{ id: 'one', jobId: 'oak', date: '2027-01-08', status: 'planned', origin: 'manual' },
      ...{ segments: [{ kind: 'work', start: '07:00', end: '15:00' }], userEdited: false },
    });
  });
});

it('never adds a shift twice when updates overlap, and carries on if a widget fails', async () => {
  const keeper = keep();
  await Promise.all([
    keeper.setShare({ calendar: family, shownAs: 'work' }),
    keeper.refresh(),
    keeper.refresh(),
  ]);
  expect(events.get('1')).toHaveLength(1);
  expect(events.get('1')![0]!.start).toBe(resolveDuty(store.get('shift', 'one')!).start * 60_000);
  expect(problems).toBeGreaterThan(0);
});

it('moves the shifts when another calendar is chosen, and takes them out at the end', async () => {
  const keeper = keep();
  await keeper.setShare({ calendar: family, shownAs: 'work' });
  await keeper.setShare({ calendar: rota, shownAs: 'work' });
  expect([events.get('1'), events.get('2')?.length]).toEqual([[], 1]);
  await keeper.setShare(null);
  expect(events.get('2')).toEqual([]);
});

it('never writes to a different calendar that has the same id on a new phone', async () => {
  const keeper = keep();
  await keeper.setShare({ calendar: family, shownAs: 'work' });
  events.clear();
  list = [{ ...family, title: 'Work meetings' }];
  await keeper.refresh();
  expect(keeper.state().shareProblem).toBe('gone');
  expect(events.size).toBe(0);
  allowed = false;
  await keeper.refresh();
  expect(keeper.state().shareProblem).toBe('denied');
});
