import {
  type ReactNode,
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react';
import { AppState } from 'react-native';

import type { Sql } from '@/db/sql';
import { type Store, createStore } from '@/db/store';
import { wallClock } from '@/domain/time/london';
import { type Backups, createBackups } from '@/services/backup/backups';
import { getState, setState } from '@/services/backup/device-state';
import { type Copy, listCopies, takeDailyCopy } from '@/services/backup/copies';
import { unusedPictures } from '@/services/backup/tidy-pictures';
import { type Actions, createActions } from '@/services/calendar/actions';
import { type OpenProblem, type Opened, openCalendar } from '@/services/calendar/open';
import { type Patterns, createPatterns } from '@/services/calendar/patterns';
import * as phone from '@/services/calendar/phone';
import { phone as realPhone } from '@/services/phone';
import { type Keeper, createKeeper } from '@/services/phone/keeper';
import { type Importer, createImporter } from '@/services/import/importer';
import { lockPort } from '@/services/lock';
import { type Lock, createLock } from '@/services/lock/lock';
import type { OtherEvent } from '@/services/phone-calendar/sync';

type Told = 'ads.consent' | 'update.tooOld';
export type Calendar = {
  store: Store;
  backups: Backups;
  actions: Actions;
  patterns: Patterns;
  keeper: Keeper;
  importer: Importer;
  lock: Lock;
  /** Things this phone only needs to be told, or to find out, once. */
  told: { has: (what: Told) => boolean; remember: (what: Told) => void };
};
export type Trouble = {
  problem: OpenProblem;
  /** Newest first. Only worth offering when the rota is damaged. */
  copies: Copy[];
  /** Sets the damaged rota aside and starts again, from a copy if one is given. */
  startAgain: (copy: Copy | null) => void;
  tryAgain: () => void;
};

const now = () => Date.now();
const londonDate = (at: number) => wallClock(Math.floor(at / 60_000)).date;
const open = () => openCalendar(phone.openRota, phone.copyFolder(), now);

function build(sql: Sql): Calendar {
  const backups = createBackups({
    sql,
    now,
    crypto: phone.phoneCrypto,
    openSpare: phone.openSpare,
    openCopy: phone.openCopy,
    copies: phone.copyFolder(),
    pictures: phone.pictureFolder(),
    chosenFile: phone.chosenFile,
  });
  const store = createStore({ sql, now });
  // If the phone is full there is no copy, but undo still puts everything back.
  const keepCopy = (reason: 'pattern' | 'import') => () => {
    try {
      backups.takeCopy(reason);
    } catch {
      // Nothing more can be done here.
    }
  };
  const patterns = createPatterns({
    store,
    now,
    newId: phone.newId,
    keepCopy: keepCopy('pattern'),
  });
  const importer = createImporter({ store, newId: phone.newId, keepCopy: keepCopy('import') });
  const keeper = createKeeper({ store, sql, now, phone: realPhone });
  const actions = createActions(store, phone.newId);
  const lock = createLock({
    ...{ port: lockPort, now },
    isOn: () => getState(sql, 'lock') !== null,
    save: (on) => setState(sql, 'lock', on ? { on: true } : null),
  });
  const told = {
    has: (what: Told) => getState(sql, what) !== null,
    remember: (what: Told) => setState(sql, what, { once: true }),
  };
  return { store, backups, patterns, keeper, importer, actions, told, lock };
}

const Context = createContext<Calendar | null>(null);
export function useCalendar(): Calendar {
  const calendar = useContext(Context);
  if (!calendar) throw new Error('useCalendar needs a CalendarProvider');
  return calendar;
}
/** Reads from the rota, and again whenever it changes. */
export function useLive<T>(read: (store: Store) => T, needs: unknown[] = []): T {
  const { store } = useCalendar();
  const version = useSyncExternalStore(store.subscribe, store.version, store.version);
  // `read` is a new function every time, so what it depends on is given in `needs`.
  // eslint-disable-next-line react-hooks/exhaustive-deps, react-hooks/use-memo
  return useMemo(() => read(store), [store, version, ...needs]);
}
const NO_EVENTS: OtherEvent[] = [];
/** Events from the phone's other calendars, for each day. */
export function useOthers(): (date: string) => OtherEvent[] {
  const { keeper } = useCalendar();
  const { others } = useSyncExternalStore(keeper.subscribe, keeper.state, keeper.state);
  return useMemo(() => (date: string) => others.get(date) ?? NO_EVENTS, [others]);
}
/** For tests. */
export const CalendarContext = Context;

/** Opens the rota before anything is shown, and looks after its backups. */
export function CalendarProvider(props: {
  children: ReactNode;
  trouble: (trouble: Trouble) => ReactNode;
}) {
  const [opened, setOpened] = useState<Opened>(open);
  const sql = 'sql' in opened ? opened.sql : null;
  const calendar = useMemo(() => sql && build(sql), [sql]);

  useEffect(() => {
    if (!sql || !calendar) return;
    const lookAfter = () => {
      try {
        calendar.patterns.fill();
      } catch {
        // The rota still opens, and it tries again next time.
      }
      try {
        const copies = phone.copyFolder();
        // Once a day is often enough to look for pictures nothing uses any more.
        if (takeDailyCopy(sql, copies, now(), londonDate)) {
          const files = phone.listPictures();
          unusedPictures({ files, sql, copies, openCopy: phone.openCopy, now: now() }).forEach(
            (file) => phone.pictureFolder().remove(file),
          );
        }
      } catch {
        // The phone may be full. There are older copies, and it tries again next time.
      }
      void calendar.backups.updateFileIfNeeded();
    };
    lookAfter();
    const { keeper, store } = calendar;
    void keeper.refresh();
    const stop = store.subscribe(keeper.soon);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') lookAfter();
      // Going away, the last change may still be waiting. Coming back, time has passed.
      if (state !== 'inactive') void keeper.refresh();
    });
    return () => {
      stop();
      subscription.remove();
    };
  }, [sql, calendar]);

  if (calendar) return <Context.Provider value={calendar}>{props.children}</Context.Provider>;

  const startAgain = (copy: Copy | null) => {
    phone.setRotaAside(now());
    const fresh = open();
    if (copy && 'sql' in fresh) {
      const { backups } = build(fresh.sql);
      backups.restore(backups.openCopy(copy), 'replace');
    }
    setOpened(fresh);
  };
  return props.trouble({
    problem: 'problem' in opened ? opened.problem : 'failed',
    copies: listCopies(phone.copyFolder()),
    startAgain,
    tryAgain: () => setOpened(open()),
  });
}
