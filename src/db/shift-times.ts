import { type SegmentInput, resolveDuty } from '@/domain/shifts/duty';

/** Any day away from a clock change will do. */
const ORDINARY_DAY = '2026-01-05';
/**
 * The clocks change on the last Sunday of March and October. Only then can the same times be fine
 * on one date and impossible on another. Starts a few days early, for a duty that lasts for days.
 */
const nearClockChange = (date: string) => /-(03|10)-(2[2-9]|3\d)$/.test(date);

/**
 * Makes a check that a shift's times make sense to the rules engine, throwing a RangeError if not.
 * It remembers what it has seen, because a pattern repeats the same few shifts hundreds of times.
 */
export function createTimesCheck() {
  const seen = new Set<string>();
  /** `date` is null for a shift type, which has none. */
  return (date: string | null, segments: string): void => {
    const day = date !== null && nearClockChange(date) ? date : ORDINARY_DAY;
    const key = day + segments;
    if (seen.has(key)) return;
    resolveDuty({ id: '', jobId: '', date: day, segments: JSON.parse(segments) as SegmentInput[] });
    seen.add(key);
  };
}
