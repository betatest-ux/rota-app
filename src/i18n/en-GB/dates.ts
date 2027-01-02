import { dayNumber, weekdayOf } from '@/domain/calendar/grid';
import type { SegmentInput } from '@/domain/shifts/duty';

export const weekdays = [
  ...['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
];
const months = [
  ...['January', 'February', 'March', 'April', 'May', 'June', 'July'],
  ...['August', 'September', 'October', 'November', 'December'],
];
const parts = (date: string) => ({
  weekday: weekdays[weekdayOf(dayNumber(date))]!,
  day: Number(date.slice(8)),
  month: months[Number(date.slice(5, 7)) - 1]!,
  year: date.slice(0, 4),
});

/** Tuesday 4 May */
export const day = (date: string) => {
  const { weekday, day, month } = parts(date);
  return `${weekday} ${day} ${month}`;
};
/** Tuesday 4 May 2027 */
export const dayAndYear = (date: string) => `${day(date)} ${date.slice(0, 4)}`;
/** Tue 4 May */
export const shortDay = (date: string) => {
  const { weekday, day, month } = parts(date);
  return `${weekday.slice(0, 3)} ${day} ${month.slice(0, 3)}`;
};
/** May 2027. Takes `2027-05` or a whole date. */
export const month = (date: string) =>
  `${months[Number(date.slice(5, 7)) - 1]} ${date.slice(0, 4)}`;
/** Apr 2026 to Mar 2027, or 2027 for a calendar year. */
export const years = (from: string, to: string) => {
  if (from.endsWith('-01-01')) return from.slice(0, 4);
  const short = (date: string) =>
    `${months[Number(date.slice(5, 7)) - 1]!.slice(0, 3)} ${date.slice(0, 4)}`;
  return `${short(from)} to ${short(to)}`;
};
/** 3 to 9 Jan 2027. Short, because it shares a line with four buttons. */
export const week = (from: string, to: string) => {
  const [a, b] = [parts(from), parts(to)];
  const start = a.month === b.month ? a.day : `${a.day} ${a.month.slice(0, 3)}`;
  return `${start} to ${b.day} ${b.month.slice(0, 3)} ${b.year}`;
};

export const clockRange = (start: string, end: string) => `${start} to ${end}`;
/** How people say a time: 9pm, 7.30am, midnight. */
export const spokenTime = (time: string) => {
  if (time === '00:00') return 'midnight';
  if (time === '12:00') return 'midday';
  const hour = Number(time.slice(0, 2));
  const minutes = time.slice(3) === '00' ? '' : `.${time.slice(3)}`;
  return `${hour % 12 || 12}${minutes}${hour < 12 ? 'am' : 'pm'}`;
};
const minuteOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
/** From one clock time to the next, going past midnight if it has to. */
const until = (from: string, to: string) => (minuteOf(to) - minuteOf(from) + 1440) % 1440;
/** Whole days between the start and the end. 14:00 to 14:30 can be a whole day and a bit. */
function wholeDays(segments: SegmentInput[]): number {
  let total = 0;
  let last = segments[0]!.start;
  for (const { start, end } of segments) {
    total += until(last, start) + (until(start, end) || 1440);
    last = end;
  }
  return Math.floor(total / 1440);
}
const later = (segments: SegmentInput[]) => {
  const days = wholeDays(segments);
  return days === 0 ? '' : days === 1 ? ' next day' : ` ${days} days later`;
};
export const shiftTimes = (segments: SegmentInput[]) =>
  clockRange(segments[0]!.start, segments.at(-1)!.end) + later(segments);
export const spokenShiftTimes = (segments: SegmentInput[]) =>
  `${spokenTime(segments[0]!.start)} to ${spokenTime(segments.at(-1)!.end)}${later(segments)}`;

const some = (number: number, one: string) =>
  `${number.toLocaleString('en-GB')} ${one}${number === 1 ? '' : 's'}`;
/** 3 hours 20 minutes */
export const length = (minutes: number) => {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return some(rest, 'minute');
  return rest === 0 ? some(hours, 'hour') : `${some(hours, 'hour')} ${some(rest, 'minute')}`;
};
/** 7h 30m. Only in tables, where there is no room for the words. */
export const shortLength = (minutes: number) =>
  `${Math.floor(minutes / 60)}h${minutes % 60 === 0 ? '' : ` ${minutes % 60}m`}`;
/** Roughly, for a countdown: 3 days, 5 hours 10 minutes. */
export const countdown = (minutes: number) =>
  minutes >= 2880 ? some(Math.floor(minutes / 1440), 'day') : length(minutes);
