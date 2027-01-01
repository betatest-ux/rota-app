import type { Row, Store } from '@/db/store';
import { type Moment, planReminders } from '@/domain/reminders/plan';
import { wallClock } from '@/domain/time/london';
import { addDays, periodContaining } from '@/domain/time/periods';
import { t } from '@/i18n/en-GB';
import { isOn } from '@/services/calendar/days';
import { paydayOf } from '@/services/pay/pay';

export type Reminder = Row<'reminder'>;
/** iPhones keep 64 at most. Two are left for the last one and a test. */
export const MOST = 62;
const AHEAD = 400;
/** A payday can come this long after its pay period started. */
const PAYDAY_LAG = 100;

type Subject = Moment & {
  title: (from: string) => string;
  body: string;
  /** The shift or appointment to open when it is tapped. */
  open?: { kind: 'shift' | 'appointment'; id: string };
};
export type Notice = {
  /** Changes when anything about it does, so an old one is never kept by mistake. */
  key: string;
  /** Milliseconds since 1970. */
  at: number;
  title: string;
  body: string;
  loud: boolean;
  sound: Reminder['sound'];
  open?: Subject['open'];
};

function shiftsFor(store: Store, rule: Reminder, today: string): Subject[] {
  const types = new Map(store.shiftTypes().map(({ id, name }) => [id, name]));
  const jobs = store.jobs();
  return store
    .shiftsBetween(addDays(today, -1), addDays(today, AHEAD))
    .filter(
      ({ status, jobId, shiftTypeId }) =>
        isOn(status) &&
        (rule.jobId === null || rule.jobId === jobId) &&
        (rule.shiftTypeIds.length === 0 || rule.shiftTypeIds.includes(shiftTypeId ?? '')),
    )
    .map((shift) => {
      const name = types.get(shift.shiftTypeId ?? '') ?? t.calendar.shift;
      const job = jobs.find(({ id }) => id === shift.jobId)?.name ?? '';
      return {
        ...{ id: shift.id, date: shift.date, time: shift.segments[0]!.start },
        title: (from) => t.reminders.notice.shift(name, from, shift.date),
        body: `${t.dates.spokenShiftTimes(shift.segments)}. ${job}`,
        open: { kind: 'shift', id: shift.id },
      };
    });
}

function appointmentsFor(store: Store, today: string): Subject[] {
  return store.appointmentsBetween(today, addDays(today, AHEAD)).map((each) => ({
    ...{ id: each.id, date: each.startDate, time: each.startTime },
    title: (from) => t.reminders.notice.appointment(each.title, from, each.startDate),
    body:
      each.startTime && each.endTime
        ? t.dates.clockRange(each.startTime, each.endTime)
        : t.calendar.allDay,
    open: { kind: 'appointment', id: each.id },
  }));
}

function payFor(store: Store, rule: Reminder, today: string): Subject[] {
  const found: Subject[] = [];
  for (const job of store.jobs()) {
    const every = job.payOptions.period;
    if (!every || (rule.jobId !== null && rule.jobId !== job.id)) continue;
    const last = addDays(today, AHEAD);
    let period = periodContaining(every, addDays(today, -PAYDAY_LAG));
    while (period.start <= last) {
      const payday = rule.kind === 'payday';
      const date = payday ? paydayOf(job, period) : period.end;
      if (date && date >= today)
        found.push({
          ...{ id: `${job.id}:${period.start}`, date, time: null },
          title: (from) => t.reminders.notice[payday ? 'payday' : 'payEnd'](from, date),
          body: t.reminders.notice[payday ? 'paydayBody' : 'payEndBody'](job.name),
        });
      period = periodContaining(every, addDays(period.end, 1));
    }
  }
  return found;
}

function subjectsFor(store: Store, rule: Reminder, today: string): Subject[] {
  if (rule.kind === 'shift') return shiftsFor(store, rule, today);
  if (rule.kind === 'appointment') return appointmentsFor(store, today);
  return payFor(store, rule, today);
}

/** What the phone should remind somebody of next. `now` is in milliseconds. */
export function readNotices(
  store: Store,
  now: number,
  rules: Reminder[] = store.reminders(),
  limit = MOST,
): Notice[] {
  const minute = Math.floor(now / 60_000);
  const today = wallClock(minute).date;
  const { planned, more } = planReminders({
    rules: rules
      .filter(({ enabled }) => enabled)
      .map((rule) => ({ rule, moments: subjectsFor(store, rule, today) })),
    ...{ now: minute, limit },
  });
  const notices = planned.map(({ rule, moment, at }): Notice => {
    const title = moment.title(wallClock(at).date);
    const { body, open } = moment;
    const { loud, sound } = rule;
    const key = JSON.stringify([rule.id, moment.id, at, title, body, loud, sound]);
    return { key, at: at * 60_000, title, body, loud, sound, open };
  });
  const last = notices.at(-1);
  // Somebody who does not open the app for weeks would otherwise stop being reminded, unawares.
  if (more && last) {
    const at = last.at + 60_000;
    const { refresh, refreshBody } = t.reminders.notice;
    notices.push({
      ...{ key: `refresh ${at}`, at, title: refresh, body: refreshBody },
      ...{ loud: false, sound: 'phone' },
    });
  }
  return notices;
}
