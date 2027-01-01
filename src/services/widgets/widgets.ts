import type { Store } from '@/db/store';
import { inkOn } from '@/domain/calendar/colour';
import { dateOf, dayNumber, weekStart } from '@/domain/calendar/grid';
import { nextShift } from '@/domain/calendar/next';
import { resolveDuty } from '@/domain/shifts/duty';
import { toMinute, wallClock } from '@/domain/time/london';
import { t } from '@/i18n/en-GB';
import { type Shift, isOn } from '@/services/calendar/days';
import { type NextShiftProps, type WeekProps, emptyNextShift, emptyWeek } from '@/widgets/props';

/** What a widget shows from `at`, in milliseconds since 1970, until the next entry. */
export type Entry<T> = { at: number; props: T };
/** After this long without the app being opened, the widgets ask for it. */
export const DAYS = 14;
const AHEAD = 120;

const changes = <T>(entries: Entry<T>[]) =>
  entries.filter(
    ({ props }, i) => i === 0 || JSON.stringify(props) !== JSON.stringify(entries[i - 1]!.props),
  );

/** The widgets for the next fortnight, so that they stay right without the app being opened. */
export function readWidgets(
  store: Store,
  now: number,
): { next: Entry<NextShiftProps>[]; week: Entry<WeekProps>[] } {
  const minute = Math.floor(now / 60_000);
  const today = dayNumber(wallClock(minute).date);
  const types = new Map(store.shiftTypes().map((type) => [type.id, type]));
  const jobs = new Map(store.jobs().map((job) => [job.id, job]));
  const look = (shift: Shift) => {
    const type = types.get(shift.shiftTypeId ?? '');
    const colour = type?.colour ?? jobs.get(shift.jobId)?.colour ?? '#47585a';
    return {
      ...{ name: type?.name ?? t.calendar.shift, code: type?.shortCode ?? '•' },
      ...{ colour, ink: inkOn(colour) },
    };
  };
  const shifts = store
    .shiftsBetween(dateOf(today - 7), dateOf(today + AHEAD))
    .filter(({ status }) => isOn(status));
  const last = today + DAYS;
  const midnights = Array.from({ length: DAYS }, (_, i) =>
    toMinute(dateOf(today + i + 1), '00:00'),
  );
  const end = midnights.at(-1)!;

  const nextAt = (at: number): NextShiftProps => {
    const found = nextShift(shifts, at);
    if (!found) return emptyNextShift;
    const { shift, started } = found;
    const days = dayNumber(shift.date) - dayNumber(wallClock(at).date);
    const day =
      days === 0
        ? t.calendar.today
        : days === 1
          ? t.calendar.tomorrow
          : t.dates.shortDay(shift.date);
    const times = t.dates.shiftTimes(shift.segments);
    return {
      ...look(shift),
      label: started ? t.widget.now : t.widget.next,
      when: started ? times : `${day}, ${times}`,
    };
  };
  const edges = shifts.flatMap((shift) => {
    const duty = resolveDuty(shift);
    return [duty.start, duty.end];
  });
  const times = [minute, ...midnights, ...edges]
    .filter((at) => at >= minute && at < end)
    .sort((a, b) => a - b);
  const next = [...new Set(times)].map((at) => ({ at, props: nextAt(at) }));

  const firstWeekday = store.setting('weekStart', 0);
  const weekAt = (at: number): WeekProps => {
    const on = dayNumber(wallClock(at).date);
    const first = weekStart(on, firstWeekday);
    const blank = emptyWeek.days[0]!;
    return {
      label: t.widget.week,
      days: Array.from({ length: 7 }, (_, i) => {
        const date = dateOf(first + i);
        const own = shifts.filter((shift) => shift.date === date);
        const { code, colour, ink } = own[0] ? look(own[0]) : blank;
        return {
          ...{ day: t.dates.shortDay(date).slice(0, 1), number: String(Number(date.slice(8))) },
          ...{ today: first + i === on, colour, ink },
          code: own.length > 1 ? `${code}+` : code,
        };
      }),
    };
  };
  const week = [minute, ...midnights.slice(0, -1)].map((at) => ({ at, props: weekAt(at) }));

  const stale = toMinute(dateOf(last), '00:00');
  const inMs = <T>(entries: Entry<T>[]) =>
    changes(entries).map(({ at, props }) => ({ at: at * 60_000, props }));
  // With no shifts at all there is nothing to go out of date.
  const worn = shifts.length > 0;
  return {
    next: inMs([
      ...next,
      ...(worn ? [{ at: stale, props: { ...emptyNextShift, name: t.widget.old, when: '' } }] : []),
    ]),
    week: inMs([
      ...week,
      ...(worn ? [{ at: stale, props: { ...emptyWeek, label: t.widget.old } }] : []),
    ]),
  };
}
