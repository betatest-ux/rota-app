/** `impossible` means the phone has nothing to unlock with, such as no PIN. */
export type Answer = 'yes' | 'no' | 'impossible';
export type LockPort = { ask: () => Promise<Answer> };

/** Long enough to answer a message, or to choose a picture, without being asked again. */
const AWAY = 60_000;

/**
 * Asks for the face, fingerprint or PIN that opens the phone. It keeps the rota private from
 * somebody holding an unlocked phone, and nothing more: the phone's own lock protects the data. So
 * if the phone cannot ask, the app opens. Nobody may lose their rota to a lock.
 */
export function createLock(options: {
  port: LockPort;
  now: () => number;
  isOn: () => boolean;
  save: (on: boolean) => void;
}) {
  const { port, now, isOn, save } = options;
  let locked = isOn();
  let asking = false;
  let left: number | null = null;
  const listeners = new Set<() => void>();
  const set = (next: boolean) => {
    if (next === locked) return;
    locked = next;
    listeners.forEach((listener) => listener());
  };
  async function ask(): Promise<Answer> {
    asking = true;
    try {
      return await port.ask();
    } catch {
      return 'impossible';
    } finally {
      asking = false;
      left = null;
    }
  }
  async function unlock(): Promise<void> {
    if (!locked || asking) return;
    const answer = await ask();
    if (answer === 'no') return;
    if (answer === 'impossible') save(false);
    set(false);
  }
  return {
    isLocked: () => locked,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    isOn,
    unlock,
    /** Turning it on or off both need the same answer, so nobody can do either by surprise. */
    async change(on: boolean): Promise<Answer> {
      const answer = await ask();
      if (answer === 'yes') save(on);
      if (answer === 'impossible') save(false);
      return answer;
    },
    /** Asking can itself send the app to the back for a moment, which does not count. */
    left: () => {
      if (!asking && left === null) left = now();
    },
    back: () => {
      // The question closing looks like coming back. Asking again then would never end.
      if (left === null) return;
      const away = now() - left;
      left = null;
      // Time going backwards means the phone's clock was changed.
      if (!asking && isOn() && (away >= AWAY || away < 0)) set(true);
      void unlock();
    },
  };
}
export type Lock = ReturnType<typeof createLock>;
