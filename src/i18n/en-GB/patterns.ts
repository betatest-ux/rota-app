import type { TemplateId } from '@/domain/patterns/builder';

import * as dates from './dates';

const shifts = (count: number) => `${count} ${count === 1 ? 'shift' : 'shifts'}`;
const days = (count: number) => `${count} ${count === 1 ? 'day' : 'days'}`;

export const templateNames: Record<TemplateId, { name: string; detail: string }> = {
  twoOnTwoOff: { name: '2 on, 2 off', detail: 'Repeats every 4 days' },
  fourOnFourOff: { name: '4 on, 4 off', detail: 'Repeats every 8 days' },
  twoTwoThree: { name: '2-2-3', detail: 'Every other weekend off' },
  alternateWeekends: { name: 'Every other weekend', detail: 'Repeats every 2 weeks' },
  rollingTwoWeeks: { name: '2 week rota', detail: 'Starts empty' },
  rollingThreeWeeks: { name: '3 week rota', detail: 'Starts empty' },
  rollingFourWeeks: { name: '4 week rota', detail: 'Starts empty' },
  oneDutyThreeOff: { name: '24 hours on, 3 days off', detail: 'Repeats every 4 days' },
};

export const patterns = {
  title: 'Patterns',
  help: 'Set up a pattern once, and the app fills in your rota for as long as you work it. You can have as many as you like.',
  none: 'You have no patterns yet.',
  add: 'Add a pattern',
  edit: 'Pattern',
  starts: (date: string) => `Starts on ${dates.day(date)}`,
  changes: (date: string) => `Changes on ${dates.day(date)}`,
  stops: (date: string) => `Stops on ${dates.day(date)}`,
  repeats: (length: number) =>
    length % 7 === 0
      ? `Repeats every ${length === 7 ? 'week' : `${length / 7} weeks`}`
      : `Repeats every ${days(length)}`,
  ended: 'Stopped',

  startWith: 'Start with',
  startWithHelp: 'You can change every day of it next.',
  own: 'Something else',
  ownDetail: 'Any length, day by day',

  brush: 'Shift to add',
  dayOff: 'Day off',
  builder: 'Your pattern',
  builderHelp: 'Choose a shift, then tap the days you work it.',
  day: (number: number) => `Day ${number}`,
  weekDay: (week: number, day: string) => `Week ${week}, ${day}`,
  countIn: 'It repeats in',
  countOptions: { days: 'Days', weeks: 'Whole weeks' },
  longer: { days: 'Add a day', weeks: 'Add a week' },
  shorter: { days: 'Remove a day', weeks: 'Remove a week' },
  average: (minutes: number) =>
    `About ${dates.length(Math.round(minutes / 15) * 15)} a week on average, with breaks and sleep-ins.`,
  empty: 'Add at least one shift to your pattern.',

  when: 'When',
  from: 'Starts on',
  changeFrom: 'Change it from',
  place: {
    days: (date: string) => `On ${dates.day(date)}, you are on`,
    weeks: (date: string) => `In the week of ${dates.day(date)}, you are on`,
  },
  at: {
    days: (at: number, of: number) => `Day ${at} of ${of}`,
    weeks: (at: number, of: number) => `Week ${at} of ${of}`,
  },
  earlier: 'One back',
  later: 'One on',

  preview: 'How your rota will look',
  new: 'new',
  outlined: 'New or changed shifts have a thick outline.',
  name: 'Name',

  adds: (count: number) =>
    `${shifts(count)} added, for the next two years. It carries on after that.`,
  swaps: (count: number) => `${shifts(count)} changed.`,
  removes: (count: number) => `${shifts(count)} taken off.`,
  keeps: (count: number) =>
    `${shifts(count)} you changed yourself ${count === 1 ? 'stays as it is' : 'stay as they are'}.`,
  taken: (count: number) => `${days(count)} left alone, because you already have a shift then.`,
  nothing: 'No shifts change.',
  past: (date: string) => `Nothing before ${dates.day(date)} changes.`,
  saveNew: 'Add to my rota',
  save: 'Change my rota',

  stop: 'Stop this pattern',
  stopFrom: 'First day without it',
  stopHelp: 'Shifts before then stay. So do any you changed yourself.',
  remove: 'Delete',
  removeTitle: 'Delete this pattern?',
  removeDetail: 'Its shifts still to come are taken off. Shifts you have worked stay.',

  follow: (count: number) =>
    `${shifts(count)} still to come from your patterns will take the new times.`,
} as const;
