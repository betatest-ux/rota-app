import type { CheckId, CheckSettings, Finding } from '@/domain/rest/review';
import type { AdultLimits, YoungLimits } from '@/rules';

import * as dates from './dates';

const { length } = dates;
const times = (count: number, one: string, many = `${one}s`) =>
  `${count} ${count === 1 ? one : many}`;

export const hours = {
  tab: 'Hours',
  period: 'Show',
  periods: { week: 'Week', pay: 'Pay period', month: 'Month', year: 'Year' },
  previous: 'Earlier',
  next: 'Later',
  job: 'Job',
  allJobs: 'All jobs',
  noPayPeriod: 'The app does not know when you are paid yet.',
  setPayPeriod: 'Set up pay periods',

  paid: 'Paid hours',
  worked: 'Worked so far',
  toCome: 'Still to come',
  leave: 'On leave',
  sick: 'Off sick',
  contracted: 'Contracted',
  /** Leave and sickness count towards contracted hours. */
  against: (minutes: number) =>
    minutes === 0
      ? 'The same as your contracted hours.'
      : `${length(Math.abs(minutes))} ${minutes > 0 ? 'more' : 'less'} than your contracted hours.`,
  againstHelp: 'Leave and sickness are counted towards your contracted hours.',
  changed: ({ shifts, paidMinutes }: { shifts: number; paidMinutes: number }) =>
    `${times(shifts, 'shift')} did not go to plan${
      paidMinutes === 0
        ? '.'
        : `: ${length(Math.abs(paidMinutes))} ${paidMinutes > 0 ? 'more' : 'less'} paid time.`
    }`,
  assumed: 'Shifts that have finished count as worked as planned, unless you say what happened.',
  summary: (shifts: number, sleepIns: number) =>
    times(shifts, 'shift') + (sleepIns > 0 ? `, with ${times(sleepIns, 'sleep-in')}` : ''),
  nothing: 'No shifts in this time.',

  threeCounts: 'Other ways to count them',
  explain: 'What do these mean?',
  working: 'Working time',
  workingHelp: 'All the time you must be at work, and all of a sleep-in. Used for rest checks.',
  minimumWage: 'Minimum wage hours',
  minimumWageHelp: 'Only the time awake and working counts in a sleep-in.',
  paidHelp:
    'What your employer pays by the hour. Sleep-ins are often paid as one amount, so only time awake is in this number.',

  average: 'Your 48-hour average',
  averageFor: (weeks: number, end: string) =>
    `Over ${Number.isInteger(weeks) ? '' : 'about '}${times(Math.max(1, Math.round(weeks)), 'week')} to ${dates.day(end)}, in all your jobs.`,
  aWeek: (minutes: number) => `${length(minutes)} a week`,
  averagePart: (from: string) =>
    `The app only has your shifts from ${dates.dayAndYear(from)}, so this is not your full average. If you started work then, add the date to your job.`,
  averageSoon: (from: string) =>
    `The app only has your shifts from ${dates.dayAndYear(from)}. It needs 4 weeks of them to show an average. Look at a later week to see it now. If you started work then, add the date to your job.`,
  averageLeave: 'Days of leave and sickness are replaced by later days you work, as the law says.',
  averageIncomplete: 'Some of those days are not in your rota yet, so this may be too low.',
  optedOut: 'You told the app you have opted out of the 48-hour limit.',

  checks: 'Worth checking',
  noChecks: 'Nothing stands out.',
  checksHelp: 'These look at all your jobs together.',
  showAll: (count: number) => `Show all ${count}`,
  why: 'Why am I seeing this?',
  whatNow: 'What you can do',
  govUk: 'Read the official guidance',
  guide: 'SocialCareKit guide',
  advice: {
    greatBritain: 'Free advice from Acas: 0300 123 1100',
    northernIreland: 'Free advice from the Labour Relations Agency: 03300 555 300',
  },
  turnOff: 'Stop showing this check',
  openShift: 'Open the shift',

  settings: 'Check settings',
  about: 'About you',
  under18: 'I am under 18',
  under18Help: 'Different limits apply.',
  roundTheClock: 'I work where there are staff all day and night',
  roundTheClockHelp: (weeks: number, usual: number) =>
    `For example, a care home. The 48-hour average then covers ${weeks} weeks instead of ${usual}.`,
  optOut: 'I have signed a 48-hour opt-out',
  strain: 'My night work is classed as hazardous or heavy',
  strainHelp: 'This comes from a risk assessment at work. If you are not sure, leave it off.',
  agreed: 'Weeks to average over, if your union or workforce agreement says',
  agreedHelp: 'Leave empty if you do not know of one.',
  badWeeks: (most: number) => `Use a whole number of weeks, up to ${most}.`,
  restBasis: 'Your employer gives weekly rest',
  restBasisOptions: { week: 'Every week', fortnight: 'Every two weeks' },
  limit: 'A weekly limit of your own',
  limitHelp:
    'For example, hours you have agreed with yourself or your family, or a limit from somebody else. It covers Monday to Sunday and all working time, sleep-ins included.',
  limitName: 'What to call it',
  limitNameExample: 'For example, My weekly limit',
  limitDefault: 'My weekly limit',
  limitHours: 'Most hours in a week',
  badLimit: 'Use a number of hours between 1 and 168.',
  which: 'Checks to show',
  howItDiffers:
    'The checker on the SocialCareKit website points out any single week over 48 hours. This app uses the average, as the law does.',
} as const;

const weekEnding = (date: string) => `the week ending ${dates.day(date)}`;
type Words = {
  name: string;
  /** What was found, with the numbers. */
  found: (finding: Finding, label: string) => string;
  /** The rule behind it, in the words GOV.UK uses. */
  rule: (rules: { adult: AdultLimits; young: YoungLimits }, settings: CheckSettings) => string[];
};
const askManager = 'Speak to your manager first. They may have a plan for it.';
const laterRest =
  'Care that runs all day and night can give you the same amount of rest at another time instead. This is called compensatory rest. If you have not been told when you will get it, ask.';
const youngExceptions = 'There are some exceptions, so check the official guidance.';

/** Compared with GOV.UK on 1 January 2027. Decision note 14 lists the pages. */
export const checkWords: Record<CheckId, Words> = {
  daily_rest: {
    name: 'Rest between shifts',
    found: ({ minutes, limitMinutes, onCallAtHome }) =>
      `${minutes === 0 ? 'No time' : length(minutes)} between these shifts. The usual rest is ${length(limitMinutes)}.${
        onCallAtHome
          ? ' You were on call at home in between, which is rest unless you are called out.'
          : ''
      }`,
    rule: ({ adult, young }, { under18 }) => [
      `Workers${under18 ? ' under 18' : ''} usually have the right to ${length((under18 ? young : adult).dailyRestMinutes)} of rest between working days.`,
      under18 ? youngExceptions : laterRest,
    ],
  },
  long_day: {
    name: 'Long time at work',
    found: ({ minutes, limitMinutes }) =>
      `${length(minutes)} from start to finish. That leaves less than the usual daily rest, which needs a day of ${length(limitMinutes)} or less.`,
    rule: ({ adult, young }, { under18 }) => [
      `The usual daily rest is ${length((under18 ? young : adult).dailyRestMinutes)} in each 24 hours. Time asleep in a sleep-in is not counted as rest here, because you have to stay at work.`,
      under18 ? youngExceptions : laterRest,
    ],
  },
  weekly_rest: {
    name: 'Time off each week',
    found: ({ date, minutes, limitMinutes, onlyWithoutDailyRest }) =>
      onlyWithoutDailyRest
        ? `Your longest time off up to ${dates.day(date)} was ${length(minutes)}. It should normally come on top of the rest between two shifts.`
        : `Your longest time off up to ${dates.day(date)} was ${length(minutes)}. The usual weekly rest is ${length(limitMinutes)}.`,
    rule: ({ adult, young }, { under18 }) =>
      under18
        ? [
            `Workers under 18 usually have the right to ${length(young.weeklyRestMinutes)} of rest each week.`,
            youngExceptions,
          ]
        : [
            `Workers have the right to ${length(adult.weeklyRestMinutes)} without any work each week, or ${length(adult.fortnightlyRestMinutes)} each fortnight. Your employer chooses which. You can change it in Check settings.`,
            'A week runs from Monday to Sunday. Time off that crosses midnight on Sunday is shared between two weeks.',
            laterRest,
          ],
  },
  break: {
    name: 'Breaks',
    found: ({ minutes, limitMinutes }) =>
      `${minutes === 0 ? 'No break' : `A break of ${length(minutes)}`} on a shift that should have ${length(limitMinutes)}.`,
    rule: ({ adult, young }, { under18 }) => {
      const rule = under18 ? young : adult;
      return [
        `Workers${under18 ? ' under 18' : ''} have the right to one rest break of ${length(rule.breakMinutes)} when they work more than ${length(rule.breakAfterMinutes)}. It should be in one go, and not at the start or end. It does not have to be paid, unless your contract says so.`,
        under18 ? youngExceptions : laterRest,
      ];
    },
  },
  break_not_entered: {
    name: 'No break entered',
    found: ({ dutyIds }) =>
      `${times(dutyIds.length, 'shift')} with no break entered, so your hours may be too high.`,
    rule: ({ adult, young }, { under18 }) => [
      `Workers${under18 ? ' under 18' : ''} have the right to a break when they work more than ${length((under18 ? young : adult).breakAfterMinutes)}.`,
      'If you get one, add it to the shift type, under Breaks and pay. Your hours and pay will then be right too. If you get none, enter 0.',
    ],
  },
  average_week: {
    name: '48-hour average',
    found: ({ date, minutes, limitMinutes }) =>
      `By ${dates.day(date)} your average would be ${length(minutes)} a week. The limit is ${length(limitMinutes)}.`,
    rule: ({ adult }, { roundTheClockCare, agreedWeeks }) => {
      const weeks =
        agreedWeeks ??
        (roundTheClockCare ? adult.averagingWeeksRoundTheClockCare : adult.averagingWeeks);
      return [
        `You cannot work more than ${length(adult.weeklyMinutes)} a week on average, unless you have chosen to opt out in writing. Every job counts. A few long weeks are fine if the average is not over.`,
        `Your average covers ${weeks} weeks. It is normally ${adult.averagingWeeks}, and ${adult.averagingWeeksRoundTheClockCare} for care that runs all day and night.`,
        `Your employer cannot treat you unfairly for refusing to opt out. If you have opted out, you can change your mind with at least ${adult.optOutNoticeDays} days’ notice, or up to ${adult.optOutNoticeMostMonths} months if your agreement says so.`,
      ];
    },
  },
  night_average: {
    name: 'Night work average',
    found: ({ date, minutes, limitMinutes }) =>
      `Up to ${dates.day(date)} you average ${length(minutes)} in each 24 hours. The usual limit is ${length(limitMinutes)}.`,
    rule: ({ adult }, { roundTheClockCare }) => [
      `If you regularly work at least ${length(adult.nightWorkerMinutes)} between ${dates.spokenTime(adult.nightStart)} and ${dates.spokenTime(adult.nightEnd)}, you are a night worker. Night workers should not average more than ${length(adult.nightAverageMinutes)} in 24 hours, and cannot opt out. Days off are allowed for in the average.`,
      ...(roundTheClockCare
        ? [
            'This limit does not apply in work that needs staff all day and night, as long as you get the same amount of rest at another time.',
          ]
        : []),
      'Your employer must offer night workers a free health assessment.',
    ],
  },
  long_night: {
    name: 'Long night shift',
    found: ({ minutes, limitMinutes }) =>
      `A night shift with ${length(minutes)} of work. The limit for hazardous or heavy night work is ${length(limitMinutes)}.`,
    rule: ({ adult }) => [
      `Night workers whose work involves special hazards, or heavy physical or mental strain, cannot work longer than ${length(adult.nightAverageMinutes)} in any 24 hours. You told the app this is your kind of work.`,
      laterRest,
    ],
  },
  sleep_in_awake: {
    name: 'A sleep-in with little sleep',
    found: ({ minutes }) =>
      `You were awake and working for ${length(minutes)}, more than half of this sleep-in.`,
    rule: () => [
      'If you are expected to sleep for most of a sleep-in, the minimum wage only covers the time you are awake to work. If you are expected to work for most of it, the minimum wage covers the whole shift.',
      'If nights like this are common, it is worth asking whether it should be a waking night. “More than half” is our own guide, not a number in the law.',
    ],
  },
  weekly_limit: {
    name: 'Your own weekly limit',
    found: ({ date, minutes, limitMinutes }, label) =>
      `${length(minutes)} in ${weekEnding(date)}. ${label}: ${length(limitMinutes)}.`,
    rule: () => [
      'You set this limit yourself. It counts all your working time from Monday to Sunday, in every job, with the whole of a sleep-in.',
    ],
  },
  young_day: {
    name: 'Hours in a day, under 18',
    found: ({ minutes, limitMinutes }) =>
      `${length(minutes)} in one day. The limit for under 18s is ${length(limitMinutes)}.`,
    rule: ({ young }) => [
      `If you are under 18, you cannot usually work more than ${length(young.dailyMinutes)} a day or ${length(young.weeklyMinutes)} a week. There is no average and no opt-out.`,
      youngExceptions,
    ],
  },
  young_week: {
    name: 'Hours in a week, under 18',
    found: ({ date, minutes, limitMinutes }) =>
      `${length(minutes)} in ${weekEnding(date)}. The limit for under 18s is ${length(limitMinutes)}.`,
    rule: ({ young }) => [
      `If you are under 18, you cannot usually work more than ${length(young.dailyMinutes)} a day or ${length(young.weeklyMinutes)} a week. There is no average and no opt-out.`,
      youngExceptions,
    ],
  },
  young_night: {
    name: 'Night work, under 18',
    found: ({ minutes }) => `${length(minutes)} of work at night.`,
    rule: ({ young }) => [
      `Workers aged 16 or 17 usually cannot work between ${dates.spokenTime(young.nightStart)} and ${dates.spokenTime(young.nightEnd)}.`,
      youngExceptions,
    ],
  },
};
export const nextSteps: Record<CheckId, string> = {
  daily_rest: askManager,
  long_day: askManager,
  weekly_rest: askManager,
  break: askManager,
  break_not_entered: 'Open the shift type and add your usual break.',
  average_week: 'Speak to your manager about your hours. You do not have to opt out.',
  night_average: askManager,
  long_night: askManager,
  sleep_in_awake: 'Keep a note of each time you are woken. The app does this if you add them.',
  weekly_limit: 'You can change this limit in Check settings.',
  young_day: askManager,
  young_week: askManager,
  young_night: askManager,
};

export const happened = {
  title: 'What really happened',
  help: 'Went to plan? You do not need to enter anything.',
  late: 'Finished late by',
  lateBy: (minutes: number) => (minutes === 0 ? 'On time' : length(minutes)),
  missedBreak: 'I missed my break',
  woken: 'Minutes awake and working',
  calledOut: 'Minutes called out',
  other: 'Enter different times',
  planned: (times: string) => `Planned: ${times}`,
  backToPlan: 'It went to plan after all',
  reason: 'Why? You can leave this empty.',
  reasonExample: 'For example, the handover ran over.',
  /** "Finished 45 minutes late. Missed break." */
  summary: (difference: {
    earlyStartMinutes: number;
    lateMinutes: number;
    breakMinutes: number;
    missedBreak: boolean;
    activeMinutes: number;
  }) => {
    const { earlyStartMinutes: early, lateMinutes: late } = difference;
    const changed = (minutes: number, more: string, less: string) =>
      minutes === 0 ? [] : [`${length(Math.abs(minutes))} ${minutes > 0 ? more : less}`];
    const said = [
      ...changed(early, 'early start', 'late start'),
      ...changed(late, 'late finish', 'early finish'),
      ...(difference.missedBreak
        ? ['missed break']
        : changed(difference.breakMinutes, 'more break', 'less break')),
      ...changed(difference.activeMinutes, 'more awake than planned', 'less awake than planned'),
    ];
    return said.length === 0 ? 'Different from planned' : said.join(', ');
  },
} as const;

export const payPeriods = {
  title: 'Pay periods',
  every: 'How often are you paid?',
  options: {
    none: 'Not sure yet',
    week: 'Every week',
    fortnight: 'Every 2 weeks',
    four_weeks: 'Every 4 weeks',
    month: 'Every month',
  },
  from: 'A day a pay period starts',
  fromHelp: 'Any one will do. Your payslip may show it.',
  startDay: 'Day of the month it starts',
  startDayHelp:
    'For example 1 for a whole month, or 16 if it runs from the 16th to the 15th. 31 means the last day.',
  badDay: 'Use a number from 1 to 31.',
  now: (from: string, to: string) => `This one runs from ${dates.day(from)} to ${dates.day(to)}.`,
} as const;
