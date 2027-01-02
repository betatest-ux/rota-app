import { toMinute, wallClock } from '../time/london';
import { addDays } from '../time/periods';
import type { Busy } from './snapshot';

export type Person = { id: string; busy: Busy[] };
export type FreeDay = {
  date: string;
  /** Nobody is at work at any time that day. */
  allDay: boolean;
  /** The longest stretch everybody is free, between 08:00 and 23:00. */
  from: string;
  to: string;
  minutes: number;
  /** People who finished a shift that morning, and may want to sleep. */
  justFinished: string[];
};

/** People plan to meet in the day, not at 4am. */
const DAY = { from: '08:00', to: '23:00' };
const LEAST = 120;

/** The days when everybody is free for two hours or more. */
export function freeTogether(people: Person[], from: string, to: string): FreeDay[] {
  const days: FreeDay[] = [];
  const all = people.flatMap(({ busy }) => busy).sort((a, b) => a.start - b.start);
  for (let date = from; date <= to; date = addDays(date, 1)) {
    const [midnight, next] = [toMinute(date, '00:00'), toMinute(addDays(date, 1), '00:00')];
    const today = all.filter(({ start, end }) => start < next && end > midnight);
    const last = toMinute(date, DAY.to);
    let [free, best] = [toMinute(date, DAY.from), { start: 0, end: 0 }];
    const look = (until: number) => {
      if (until - free > best.end - best.start) best = { start: free, end: until };
    };
    for (const { start, end } of today) {
      look(Math.min(start, last));
      free = Math.max(free, end);
    }
    look(last);
    const minutes = best.end - best.start;
    if (minutes < LEAST) continue;
    days.push({
      ...{ date, minutes, allDay: today.length === 0 },
      ...{ from: wallClock(best.start).time, to: wallClock(best.end).time },
      justFinished: people
        .filter(({ busy }) =>
          busy.some(({ start, end }) => start < midnight && end > midnight && end < best.end),
        )
        .map(({ id }) => id),
    });
  }
  return days;
}
