import { share } from '../hours/share';
import { type Period, addDays, daysBetween } from '../time/periods';

export type DatedMinutes = { date: string; minutes: number };

/**
 * Puts the hours of one booking on dates, so that leave across the end of a leave year, or today,
 * is counted on the right side. They go on its shifts, or evenly on its days if it has none.
 */
export function spreadLeave(
  booking: { startDate: string; endDate: string; minutes: number },
  shifts: DatedMinutes[],
): DatedMinutes[] {
  const weighted = shifts.filter(({ minutes }) => minutes > 0);
  const on =
    weighted.length > 0
      ? weighted
      : Array.from({ length: daysBetween(booking.startDate, booking.endDate) + 1 }, (_, i) => ({
          ...{ date: addDays(booking.startDate, i), minutes: 1 },
        }));
  const minutes = share(
    booking.minutes,
    on.map((each) => each.minutes),
  );
  return on.map(({ date }, i) => ({ date, minutes: minutes[i]! }));
}

export type Spell = Period & { minutes: number; shifts: number };
/** Sickness with no work in between is one spell, as employers and sick pay rules count it. */
export function sickSpells(sick: Spell[], worked: string[]): Spell[] {
  const spells: Spell[] = [];
  for (const next of [...sick].sort((a, b) => a.start.localeCompare(b.start))) {
    const last = spells.at(-1);
    if (last && !worked.some((date) => date > last.end && date < next.start)) {
      last.end = next.end > last.end ? next.end : last.end;
      last.minutes += next.minutes;
      last.shifts += next.shifts;
    } else spells.push({ ...next });
  }
  return spells;
}
