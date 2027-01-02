import type { Sql } from '@/db/sql';
import type { Store } from '@/db/store';
import { toMinute, wallClock } from '@/domain/time/london';
import { addDays } from '@/domain/time/periods';
import { getState, setState } from '@/services/backup/device-state';
import {
  type OtherEvent,
  type Share,
  eventsByDay,
  isSame,
  removeShifts,
  syncShifts,
} from '@/services/phone-calendar/sync';
import { readNotices } from '@/services/reminders/reminders';
import { setNotices } from '@/services/reminders/set';
import { readWidgets } from '@/services/widgets/widgets';

import type { Phone, PhoneCalendar } from './types';

const SOON = 800;
const BACK = 62;
const AHEAD = 400;

export type ShareProblem = 'denied' | 'gone' | 'failed';
type State = {
  /** Events from other calendars, for each day. */
  others: ReadonlyMap<string, OtherEvent[]>;
  shareProblem: ShareProblem | null;
};

/**
 * Keeps everything outside the app the same as the rota: reminders, widgets and the phone's
 * calendars. It runs when the app opens, and soon after every change.
 */
export function createKeeper(options: { store: Store; sql: Sql; now: () => number; phone: Phone }) {
  const { store, sql, now, phone } = options;
  let state: State = { others: new Map(), shareProblem: null };
  const listeners = new Set<() => void>();
  const show = (part: Partial<State>) => {
    state = { ...state, ...part };
    listeners.forEach((listener) => listener());
  };

  const share = () => getState(sql, 'calendar.share');
  const shown = () => getState(sql, 'calendar.shown') ?? [];

  async function updateShare(): Promise<void> {
    const wanted = share();
    if (!wanted) return show({ shareProblem: null });
    if (!(await phone.calendars.allowed())) return show({ shareProblem: 'denied' });
    const found = (await phone.calendars.list()).find((each) => isSame(each, wanted.calendar));
    if (!found?.canChange) return show({ shareProblem: 'gone' });
    await syncShifts(store, phone.calendars, { share: wanted, now: now() });
    show({ shareProblem: null });
  }
  async function readOthers(): Promise<void> {
    const wanted = shown();
    if (wanted.length === 0 || !(await phone.calendars.allowed()))
      return state.others.size > 0 ? show({ others: new Map() }) : undefined;
    const today = wallClock(Math.floor(now() / 60_000)).date;
    const from = toMinute(addDays(today, -BACK), '00:00') * 60_000;
    const to = toMinute(addDays(today, AHEAD), '00:00') * 60_000;
    const listed = await phone.calendars.list();
    const events = await Promise.all(
      listed
        .filter((each) => wanted.some((calendar) => isSame(each, calendar)))
        .map(({ id }) => phone.calendars.events(id, from, to)),
    );
    show({ others: eventsByDay(events.flat()) });
  }
  async function updateReminders(): Promise<void> {
    const notices = readNotices(store, now());
    // Never ask for alarms until somebody has chosen one.
    const alarms = store.reminders().some(({ loud }) => loud) ? await phone.alarms() : null;
    await setNotices(notices, { notices: phone.notices, alarms, idFor: phone.idFor });
  }

  async function update(): Promise<void> {
    // One that fails must not stop the others.
    await Promise.allSettled([
      (async () => phone.showWidgets(readWidgets(store, now())))(),
      updateReminders(),
      updateShare().catch(() => show({ shareProblem: 'failed' })),
      readOthers(),
    ]);
  }
  // Two at once would each add the same events. One asked for meanwhile runs afterwards.
  let running: Promise<void> | null = null;
  let again = false;
  async function refresh(): Promise<void> {
    if (timer) clearTimeout(timer);
    timer = null;
    if (running) {
      again = true;
      return running;
    }
    running = (async () => {
      do {
        again = false;
        await update();
      } while (again);
    })();
    try {
      await running;
    } finally {
      running = null;
    }
  }
  let timer: ReturnType<typeof setTimeout> | null = null;

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    state: () => state,
    refresh,
    /** For changes, as painting a month makes thirty of them. */
    soon() {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void refresh(), SOON);
    },
    ...{ share, shown, phone },
    /** Calendars other people share, for finding days off together. Only read when needed. */
    people: () => getState(sql, 'calendar.people') ?? [],
    setPeople: (next: PhoneCalendar[]) => setState(sql, 'calendar.people', next),
    /** Starts, changes or stops putting shifts in a calendar. The old one is tidied first. */
    async setShare(next: Share | null): Promise<void> {
      const before = share();
      setState(sql, 'calendar.share', next);
      await running;
      if (before && !(next && isSame(before.calendar, next.calendar))) {
        try {
          const found = (await phone.calendars.list()).some((each) =>
            isSame(each, before.calendar),
          );
          if (found) await removeShifts(phone.calendars, before.calendar, now());
        } catch {
          // The calendar may have gone, and then so have the events.
        }
      }
      await refresh();
    },
    async setShown(next: PhoneCalendar[]): Promise<void> {
      setState(sql, 'calendar.shown', next);
      await refresh();
    },
  };
}
export type Keeper = ReturnType<typeof createKeeper>;
