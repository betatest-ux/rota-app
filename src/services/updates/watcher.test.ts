import type { Decision } from '@/domain/updates/updates';

import { type StorePort, createUpdates } from './watcher';

const HOUR = 3_600_000;
function build() {
  const phone = {
    ...{ now: 0, online: true, decision: 'needed' as Decision, interrupted: false },
    ...{ checks: 0, starts: 0, canStart: true },
    answer: null as Promise<never> | null,
    signal: (_online: boolean) => undefined as void,
  };
  const store: StorePort = {
    online: async () => phone.online,
    onOnlineChange: (listener) => {
      phone.signal = (online) => {
        phone.online = online;
        listener(online);
      };
      return () => undefined;
    },
    check: async () => {
      phone.checks++;
      if (phone.answer) return phone.answer;
      return { decision: phone.decision, interrupted: phone.interrupted };
    },
    start: async () => {
      phone.starts++;
      return phone.canStart;
    },
  };
  const updates = createUpdates({ store, now: () => phone.now });
  updates.watchSignal();
  return { phone, updates };
}
const settle = () => jest.advanceTimersByTimeAsync(0);
beforeAll(() => jest.useFakeTimers());
afterAll(() => jest.useRealTimers());

test('an update is asked for, and stays asked for until it is installed', async () => {
  const { updates, phone } = build();
  const heard = jest.fn();
  updates.subscribe(heard);
  await updates.look();
  expect(updates.state()).toBe('needed');
  expect(heard).toHaveBeenCalledTimes(1);
  // The user cancelled and came back.
  expect(await updates.start()).toBe(true);
  await updates.look();
  expect(updates.state()).toBe('needed');
  expect(phone.starts).toBe(1);
});

test('no update: looks again only after six hours', async () => {
  const { updates, phone } = build();
  phone.decision = 'none';
  await updates.look();
  phone.now = 5 * HOUR;
  await updates.look();
  expect(phone.checks).toBe(1);
  phone.now = 6 * HOUR;
  phone.decision = 'needed';
  await updates.look();
  expect(updates.state()).toBe('needed');
});

test('no signal: the app opens, even if the store remembers an update', async () => {
  const { updates, phone } = build();
  phone.online = false;
  await updates.look();
  expect(updates.state()).toBe('none');
  expect(phone.checks).toBe(0);
  // It looks again as soon as it can, without waiting six hours.
  phone.signal(true);
  await settle();
  expect(updates.state()).toBe('needed');
});

test('losing the signal while blocked opens the app', async () => {
  const { updates, phone } = build();
  await updates.look();
  phone.signal(false);
  expect(updates.state()).toBe('none');
});

test('a check that fails, or takes too long, opens the app', async () => {
  const { updates, phone } = build();
  phone.answer = Promise.reject(new Error('store'));
  await updates.look();
  expect(updates.state()).toBe('none');
  phone.answer = new Promise(() => undefined);
  const slow = updates.look();
  await jest.advanceTimersByTimeAsync(10_000);
  await slow;
  expect(updates.state()).toBe('none');
  // Neither counts as having checked.
  phone.answer = null;
  await updates.look();
  expect(updates.state()).toBe('needed');
  // And if the store stops answering while blocked, nobody stays blocked.
  phone.answer = Promise.reject(new Error('store'));
  await updates.look();
  expect(updates.state()).toBe('none');
});

test('an old answer that comes late is ignored', async () => {
  const { updates, phone } = build();
  let reply: (value: never) => void = () => undefined;
  phone.answer = new Promise((resolve) => (reply = resolve));
  const first = updates.look();
  await settle();
  phone.answer = null;
  phone.decision = 'none';
  await updates.look();
  reply({ decision: 'needed', interrupted: false } as never);
  await first;
  expect(updates.state()).toBe('none');
});

test('an update that cannot start opens the app', async () => {
  const { updates, phone } = build();
  await updates.look();
  phone.canStart = false;
  expect(await updates.start()).toBe(false);
  expect(updates.state()).toBe('none');
  await updates.look();
  expect(updates.state()).toBe('none');
});

test('an interrupted update carries on by itself, but only once', async () => {
  const { updates, phone } = build();
  phone.interrupted = true;
  await updates.look();
  expect(phone.starts).toBe(1);
  await updates.look();
  expect(phone.starts).toBe(1);
  expect(updates.state()).toBe('needed');
});

test('a withdrawn update stops blocking', async () => {
  const { updates, phone } = build();
  await updates.look();
  phone.decision = 'none';
  await updates.look();
  expect(updates.state()).toBe('none');
});
