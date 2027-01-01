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
const ends = (segments: SegmentInput[]) => [segments[0]!.start, segments.at(-1)!.end] as const;
export const shiftTimes = (segments: SegmentInput[]) => clockRange(...ends(segments));
export const spokenShiftTimes = (segments: SegmentInput[]) => {
  const [start, end] = ends(segments);
  return `${spokenTime(start)} to ${spokenTime(end)}`;
};

const some = (number: number, one: string) => `${number} ${one}${number === 1 ? '' : 's'}`;
/** 3 hours 20 minutes */
export const length = (minutes: number) => {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return some(rest, 'minute');
  return rest === 0 ? some(hours, 'hour') : `${some(hours, 'hour')} ${some(rest, 'minute')}`;
};
/** Roughly, for a countdown: 3 days, 5 hours 10 minutes. */
export const countdown = (minutes: number) =>
  minutes >= 2880 ? some(Math.floor(minutes / 1440), 'day') : length(minutes);
