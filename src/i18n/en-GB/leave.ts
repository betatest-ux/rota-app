import type { TimeOff } from '@/db/schema';
import type { LeaveIdea } from '@/domain/leave/planner';
import type { Nation } from '@/rules';
import type { Entitlement, SickSpell } from '@/services/leave/leave';

import * as dates from './dates';

const { length } = dates;
const count = (number: number, one: string) =>
  `${number.toLocaleString('en-GB')} ${one}${number === 1 ? '' : 's'}`;
const range = (from: string, to: string) =>
  (from === to ? '' : `${dates.shortDay(from)} to `) + `${dates.shortDay(to)} ${to.slice(0, 4)}`;

const kinds: Record<TimeOff, string> = {
  annual: 'Annual leave',
  sick: 'Sickness',
  family: 'Maternity, paternity, adoption or parental',
  unpaid: 'Unpaid leave',
  other: 'Other paid leave',
};

export const leave = {
  tab: 'Leave',
  job: 'Job',
  kinds,
  range,

  start: 'Keep track of your leave',
  startHelp:
    'Say when your leave year starts. The app then works out what you have left, as you book leave.',
  setUp: 'Set up my leave',

  left: 'Annual leave left',
  over: (minutes: number) => `That is ${length(minutes)} more than you have.`,
  entitlement: 'For the year',
  builtUp: 'Built up so far',
  carriedOver: 'Carried over',
  taken: 'Taken',
  booked: 'Booked',
  source: (entitlement: Entitlement, nation: Nation) => {
    if (entitlement.from === 'contract') return 'This uses the amount you entered.';
    if (entitlement.from === 'law')
      return 'This is the legal minimum for your contracted hours. Your contract may give you more.';
    if (entitlement.from === 'hours')
      return [
        'The law gives people with irregular hours leave for each hour worked, added at the end of each pay period.',
        `With the shifts in your rota, it would be ${length(entitlement.expected)} by the end of the year.`,
        ...(entitlement.since
          ? [
              `It only knows about shifts from ${dates.dayAndYear(entitlement.since)}. Leave built up before then, or while off sick, is not in it.`,
            ]
          : []),
      ].join(' ');
    return {
      no_hours:
        'To work out your leave, the app needs your contracted hours or the amount your contract gives you.',
      no_rate_in_law:
        nation === 'northern_ireland'
          ? 'The law in Northern Ireland does not set a rate for irregular hours. Ask your employer how much leave you get, and enter it here.'
          : 'The app cannot work out your leave. Ask your employer how much you get, and enter it here.',
      no_rules:
        'The app does not have the rules for this leave year. You can enter your own amount.',
    }[entitlement.reason];
  },
  enter: 'Enter my leave',
  hoursNotDays: 'Leave is counted in hours, because a 12-hour shift uses more than a 7-hour one.',

  bookings: 'Time off',
  noBookings: 'Nothing booked in this leave year.',
  book: 'Book time off',
  bookingDetail: (kind: TimeOff, minutes: number) => `${kinds[kind]}, ${length(minutes)}`,
  stillOn: (shifts: number) =>
    `${count(shifts, 'shift')} on these days ${shifts === 1 ? 'is' : 'are'} still marked as work.`,

  planner: 'Find the longest break',
  plannerDetail: 'See which shifts to take off for the most days off in a row.',
  plannerTitle: 'Leave planner',
  plannerHelp: 'Pick a month. The app looks for the longest breaks you could make from your rota.',
  plannerShifts: 'How many shifts would you take off?',
  shiftChoice: (shifts: number) => `Up to ${shifts}`,
  plannerNone:
    'Nothing found for this month. Check that your shifts are in the calendar and that you have leave left.',
  ideaTitle: (idea: LeaveIdea) => `${count(idea.days, 'day')} off in a row`,
  ideaDetail: (idea: LeaveIdea) =>
    `${range(idea.start, idea.end)}. Takes ${count(idea.shifts, 'shift')}, ${length(idea.leaveMinutes)} of leave.`,
  plannerNote:
    'These are ideas. Your employer still has to agree. Shifts in your other jobs are avoided.',
  leftNow: (minutes: number) => `You have ${length(minutes)} left.`,

  sickness: 'Sickness',
  sickSummary: (spells: number, shifts: number) =>
    spells === 0
      ? 'Nothing recorded in the last 12 months.'
      : `${count(spells, 'spell')} and ${count(shifts, 'shift')} missed in the last 12 months.`,
  sickDetail: ({ shifts, minutes }: SickSpell) =>
    `${count(shifts, 'shift')} missed, ${length(minutes)}`,
  addSick: 'Record sickness',
  sickGuide: 'Sick pay for care workers',
  sickOfficial: 'Sick pay and fit notes: official guide',
  sickPrivate: 'This stays on your phone. Nobody at work can see it.',

  bookTitle: 'Book time off',
  editTitle: 'Time off',
  kind: 'What is it?',
  first: 'First day off',
  last: 'Last day off',
  badDates: 'The last day is before the first.',
  overlaps: 'You already have time off on some of these days.',
  covers: (shifts: number, minutes: number) =>
    shifts === 0
      ? 'There are no shifts on these days.'
      : `This takes off ${count(shifts, 'shift')}, ${length(minutes)}.`,
  coversHelp: 'They stay in your calendar, marked as off.',
  unpaidShifts: (shifts: number) =>
    `${count(shifts, 'shift')} here ${shifts === 1 ? 'has' : 'have'} no hourly pay, such as a sleep-in paid as a flat amount, so ${shifts === 1 ? 'it counts' : 'they count'} as 0 hours. Ask how your employer counts leave for ${shifts === 1 ? 'it' : 'them'}.`,
  hours: 'Hours of leave used',
  hoursHelp: 'Worked out from your shifts. Change it if your employer counts it another way.',
  hoursSick: 'Hours missed',
  useWorkedOut: (minutes: number) => `Use ${length(minutes)}`,
  badHours: 'Enter the hours, such as 24 or 7.5.',
  onlyAnnual: 'Only annual leave comes out of your allowance.',
  cancelBooking: 'Cancel this time off',
  cancelTitle: 'Cancel this time off?',
  cancelDetail: 'The shifts go back to being worked. You can undo this.',
  remains: (minutes: number) =>
    minutes >= 0
      ? `You would have ${length(minutes)} left.`
      : `That is ${length(-minutes)} more than you have left.`,

  settings: 'My leave',
  yearStarts: 'When does your leave year start?',
  yearStartsHelp:
    'It is in your contract. If it does not say, it starts on the day you started the job.',
  yearChoices: {
    april: '1 April',
    january: '1 January',
    started: 'The day I started',
    other: 'Another day',
  },
  aStart: 'The start of any leave year',
  yearNow: (from: string, to: string) => `This leave year: ${range(from, to)}.`,
  daysPerWeek: 'Days you work in a usual week',
  daysPerWeekHelp: 'An average is fine: four on, four off is 3.5. It only matters above 5 days.',
  badDays: 'Enter a number from 0.5 to 7.',
  contract: 'How much leave do you get?',
  contractChoices: { law: 'The legal minimum', hours: 'Hours', weeks: 'Weeks', days: 'Days' },
  forYear: (from: string, to: string) => `Leave year ${range(from, to)}`,
  amount: { hours: 'Hours a year', weeks: 'Weeks a year', days: 'Days a year' },
  hoursInDay: 'Hours in one of those days',
  comesTo: (minutes: number) => `That is ${length(minutes)}.`,
  badAmount: 'Enter a number.',
  needsContract: 'Weeks need your contracted hours, which are on the job page.',
  carryOver: 'Hours carried over from last year',
  carryOverHelp: 'Leave empty if there are none.',
  openJob: 'Contracted hours and job details',
  calculator: 'SocialCareKit holiday calculator',
  official: 'Holiday rights: official guide',
} as const;
