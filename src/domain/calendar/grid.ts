/*
 * Plain day counting for drawing calendars. A month has 42 cells and people scroll through years,
 * so this avoids the slower date library. A test checks that the two agree.
 */
const DAY = 86_400_000;

/** Days since 1 January 1970. */
export const dayNumber = (date: string) =>
  Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8))) / DAY;
export const dateOf = (day: number) => new Date(day * DAY).toISOString().slice(0, 10);

/** `2027-01` as a whole number, so months can be counted. */
export const monthNumber = (date: string) =>
  Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1;
export const monthOf = (month: number) =>
  `${Math.floor(month / 12)}-${String((month % 12) + 1).padStart(2, '0')}`;

/** 0 is Monday, 6 is Sunday. 1 January 1970 was a Thursday. */
export const weekdayOf = (day: number) => (((day + 3) % 7) + 7) % 7;
/** The first day of the week that a day is in. `firstWeekday` is the day weeks start on. */
export const weekStart = (day: number, firstWeekday: number) =>
  day - ((weekdayOf(day) - firstWeekday + 7) % 7);

/** Always six whole weeks, so every month is the same height. */
export function monthGrid(month: number, firstWeekday: number): string[] {
  const first = weekStart(dayNumber(`${monthOf(month)}-01`), firstWeekday);
  return Array.from({ length: 42 }, (_, i) => dateOf(first + i));
}
