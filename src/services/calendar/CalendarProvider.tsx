import { type ReactNode, createContext, useContext, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';

import type { Sql } from '@/db/sql';
import { type Store, createStore } from '@/db/store';
import { wallClock } from '@/domain/time/london';
import { type Backups, createBackups } from '@/services/backup/backups';
import { type Copy, listCopies, takeDailyCopy } from '@/services/backup/copies';
import { type OpenProblem, type Opened, openCalendar } from '@/services/calendar/open';
import * as phone from '@/services/calendar/phone';

export type Calendar = { store: Store; backups: Backups };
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
  return { store: createStore({ sql, now }), backups };
}

const Context = createContext<Calendar | null>(null);
export function useCalendar(): Calendar {
  const calendar = useContext(Context);
  if (!calendar) throw new Error('useCalendar needs a CalendarProvider');
  return calendar;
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
        takeDailyCopy(sql, phone.copyFolder(), now(), londonDate);
      } catch {
        // The phone may be full. There are older copies, and it tries again next time.
      }
      void calendar.backups.updateFileIfNeeded();
    };
    lookAfter();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') lookAfter();
    });
    return () => subscription.remove();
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
