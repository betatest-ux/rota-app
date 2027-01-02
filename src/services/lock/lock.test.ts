import { type Answer, createLock } from './lock';

function build(on: boolean) {
  const phone = { on, now: 1_000_000, answer: 'yes' as Answer | Error, asked: 0 };
  const lock = createLock({
    port: {
      ask: async () => {
        phone.asked++;
        if (phone.answer instanceof Error) throw phone.answer;
        return phone.answer;
      },
    },
    now: () => phone.now,
    isOn: () => phone.on,
    save: (next) => (phone.on = next),
  });
  const away = (time: number) => {
    lock.left();
    phone.now += time;
    lock.back();
  };
  return { phone, lock, away };
}
const settle = () => new Promise<void>((resolve) => setImmediate(() => resolve()));

test('asks when the app opens, and until the answer is right', async () => {
  const { phone, lock } = build(true);
  expect(lock.isLocked()).toBe(true);
  phone.answer = 'no';
  await lock.unlock();
  expect(lock.isLocked()).toBe(true);
  phone.answer = 'yes';
  const heard = jest.fn();
  lock.subscribe(heard);
  await lock.unlock();
  expect(lock.isLocked()).toBe(false);
  expect(heard).toHaveBeenCalledTimes(1);
});

test('asks again after a minute away, but not sooner', async () => {
  const { phone, lock, away } = build(true);
  await lock.unlock();
  phone.answer = 'no';
  away(59_999);
  expect(lock.isLocked()).toBe(false);
  away(60_000);
  expect(lock.isLocked()).toBe(true);
  await settle();
  expect(phone.asked).toBe(2);
});

test('putting the clock back does not get around it', async () => {
  const { lock, phone, away } = build(true);
  await lock.unlock();
  phone.answer = 'no';
  away(-5_000);
  expect(lock.isLocked()).toBe(true);
});

test('never asks when it is off', async () => {
  const { phone, lock, away } = build(false);
  expect(lock.isLocked()).toBe(false);
  away(1e9);
  await settle();
  expect([lock.isLocked(), phone.asked]).toEqual([false, 0]);
});

test('a phone that cannot ask opens the app, and turns the lock off', async () => {
  for (const answer of ['impossible', new Error('broken')] as const) {
    const { phone, lock } = build(true);
    phone.answer = answer;
    await lock.unlock();
    expect([lock.isLocked(), phone.on]).toEqual([false, false]);
  }
});

test('turning it on or off needs the right answer', async () => {
  const { phone, lock } = build(false);
  phone.answer = 'no';
  expect(await lock.change(true)).toBe('no');
  expect(phone.on).toBe(false);
  phone.answer = 'impossible';
  expect(await lock.change(true)).toBe('impossible');
  expect(phone.on).toBe(false);
  phone.answer = 'yes';
  await lock.change(true);
  // It has just been answered, so it does not lock at once.
  expect([phone.on, lock.isLocked()]).toEqual([true, false]);
  phone.answer = 'no';
  await lock.change(false);
  expect(phone.on).toBe(true);
});

test('the question itself does not count as leaving', async () => {
  const { phone, lock } = build(true);
  const asked = lock.unlock();
  // On Android the PIN is a screen of its own, and may take a while.
  lock.left();
  phone.now += 90_000;
  lock.back();
  await asked;
  await settle();
  expect([lock.isLocked(), phone.asked]).toEqual([false, 1]);
});

test('saying no leaves it to the button, until the app has really been left', async () => {
  const { phone, lock, away } = build(true);
  phone.answer = 'no';
  await lock.unlock();
  // An iPhone says the app is back when the question closes.
  lock.back();
  await settle();
  expect(phone.asked).toBe(1);
  away(5_000);
  await settle();
  expect(phone.asked).toBe(2);
});
