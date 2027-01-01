import { resolveDuty, type Duty, type ResolvedDuty } from '../shifts/duty';

/** The shift being worked now, or else the next one. `now` is minutes since 1970. */
export function nextShift<T extends Duty>(
  shifts: T[],
  now: number,
): { shift: T; duty: ResolvedDuty; started: boolean } | null {
  let best: { shift: T; duty: ResolvedDuty; started: boolean } | null = null;
  for (const shift of shifts) {
    const duty = resolveDuty(shift);
    if (duty.end <= now) continue;
    if (!best || duty.start < best.duty.start) {
      best = { shift, duty, started: duty.start <= now };
    }
  }
  return best;
}
