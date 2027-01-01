import type { Bell } from '@/services/phone/types';

import type { Notice } from './reminders';
import { MOST_ALARMS, setNotices } from './set';

const notice = (key: string, loud = false): Notice => ({
  ...{ key, at: 1, title: key, body: '', loud, sound: 'phone' },
});
const bell = (most = Infinity) => {
  const list = new Map<string, Notice>();
  const done: string[] = [];
  const self: Bell = {
    waiting: async () => [...list.keys()],
    set: async (id, each) => {
      if (list.size >= most) throw new Error('Full');
      done.push(`+${id}`);
      list.set(id, each);
    },
    cancel: async (id) => {
      done.push(`-${id}`);
      list.delete(id);
    },
  };
  return { self, list, done };
};
const idFor = async (key: string) => `id ${key}`;

it('only changes what is different', async () => {
  const notices = bell();
  const set = (...keys: string[]) =>
    setNotices(
      keys.map((key) => notice(key)),
      { notices: notices.self, alarms: null, idFor },
    );
  await set('a', 'b');
  notices.done.length = 0;
  await set('b', 'c');
  expect(notices.done).toEqual(['-id a', '+id c']);
});

it('rings loud ones with AlarmKit, and never twice', async () => {
  const [notices, alarms] = [bell(), bell()];
  const loud = [notice('a', true), notice('b')];
  await setNotices(loud, { notices: notices.self, alarms: null, idFor });
  expect([...notices.list.keys()]).toEqual(['id a', 'id b']);
  // Alarms have been allowed since.
  await setNotices(loud, { notices: notices.self, alarms: alarms.self, idFor });
  expect([...notices.list.keys()]).toEqual(['id b']);
  expect([...alarms.list.keys()]).toEqual(['id a']);
  // And now not any more.
  await setNotices(loud, { notices: notices.self, alarms: null, idFor });
  expect([...notices.list.keys()].sort()).toEqual(['id a', 'id b']);
});

it('falls back to notifications when there is no room for more alarms', async () => {
  const many = Array.from({ length: 30 }, (_, i) => notice(String(i), true));
  for (const [most, expected] of [
    [3, 3],
    [Infinity, MOST_ALARMS],
  ] as const) {
    const [notices, alarms] = [bell(), bell(most)];
    await setNotices(many, { notices: notices.self, alarms: alarms.self, idFor });
    expect(alarms.list.size).toBe(expected);
    expect(notices.list.size).toBe(30 - expected);
  }
});
