import { type Decision, isCheckDue } from '@/domain/updates/updates';

/** The store this phone uses. Anything that goes wrong in it may reject. */
export type StorePort = {
  /** Whether the phone can reach the internet at this moment. Sends nothing itself. */
  online: () => Promise<boolean>;
  onOnlineChange: (listener: (online: boolean) => void) => () => void;
  /** `interrupted` is an update that had started and did not finish. */
  check: () => Promise<{ decision: Decision; interrupted: boolean }>;
  /** Begins the update, or opens its page. False if that was not possible. */
  start: () => Promise<boolean>;
};

const TOO_LONG = 10_000;

/**
 * Decides when an update is required (PLAN.md section 4.1). Nobody may be kept from their rota by
 * an update they cannot install, so every failure, delay and lost signal opens the app.
 */
export function createUpdates(options: { store: StorePort; now: () => number }) {
  const { store, now } = options;
  let state: Decision = 'none';
  let last: number | null = null;
  /** Only the newest check counts. */
  let turn = 0;
  let resumed = false;
  const listeners = new Set<() => void>();
  const set = (next: Decision) => {
    if (next === state) return;
    state = next;
    listeners.forEach((listener) => listener());
  };

  async function start(): Promise<boolean> {
    const started = await store.start().catch(() => false);
    // It cannot be installed now, so the app opens. It asks again another time.
    if (!started) set('none');
    return started;
  }

  async function look(): Promise<void> {
    // While blocked it looks every time, in case the signal has gone or the update was withdrawn.
    if (state !== 'needed' && !isCheckDue(last, now())) return;
    const mine = ++turn;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), TOO_LONG);
    });
    // Google Play can answer from memory with no signal, so that is checked as well.
    const answer = async () => ((await store.online()) ? store.check() : null);
    const found = await Promise.race([answer().catch(() => null), late]);
    clearTimeout(timer);
    if (mine !== turn) return;
    // Without an answer it has not been checked, so the next time the app opens counts.
    last = found ? now() : null;
    set(found?.decision ?? 'none');
    if (found?.interrupted && found.decision === 'needed' && !resumed) {
      // Once only, or somebody who cancels would be sent straight back.
      resumed = true;
      await start();
    }
  }

  return {
    state: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    look,
    start,
    /** Call once. Opens the app if the signal goes while an update is being asked for. */
    watchSignal: () =>
      store.onOnlineChange((online) => {
        if (!online && state === 'needed') {
          turn++;
          last = null;
          set('none');
        } else if (online && last === null) void look();
      }),
  };
}
export type Updates = ReturnType<typeof createUpdates>;
