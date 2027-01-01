import type { PayLine } from '@/domain/pay/gross';
import type { WageBand } from '@/domain/pay/minimum-wage';
import type { Comparison } from '@/domain/payslip/compare';
import type { Suspect } from '@/domain/payslip/explain';
import type { SegmentKind } from '@/domain/shifts/duty';
import type { MinimumWageRates } from '@/rules';

import * as dates from './dates';

const { length } = dates;
const times = (count: number, one: string) => `${count} ${one}${count === 1 ? '' : 's'}`;
/** £1,234.50. A rate can have up to four decimal places. */
export const money = (amount: number) =>
  (amount / 10_000).toLocaleString('en-GB', {
    style: 'currency',
    currency: 'GBP',
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  });
const percent = (basisPoints: number) => `${Number((basisPoints / 100).toFixed(2))}%`;

export const payKinds: Record<SegmentKind, string> = {
  work: 'Ordinary work',
  waking_night: 'Waking nights',
  sleep_in: 'Sleep-ins',
  on_call_home: 'On call at home',
  on_call_site: 'On call at work',
  training: 'Training',
  supervision: 'Supervision',
  travel_between_sites: 'Travel between visits',
};
const list = (words: string[]) =>
  words.length < 2
    ? words.join('')
    : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;

type Rule = {
  kind: 'base' | 'enhancement' | 'overtime' | 'flat';
  amount: number | null;
  basisPoints: number | null;
  segmentKinds: SegmentKind[];
  days: number[];
  fromTime: string | null;
  toTime: string | null;
  bankHolidays: boolean;
  overtimePer: 'day' | 'week' | 'month' | 'pay_period' | null;
  overtimeAfterMinutes: number | null;
};
const overtimePer = { day: 'a day', week: 'a week', month: 'a month', pay_period: 'a pay period' };
const ruleDays = (days: number[]) => {
  const key = days.join('');
  if (key === '' || days.length === 7) return [];
  if (key === '56') return ['weekends'];
  if (key === '01234') return ['Monday to Friday'];
  return [list(days.map((day) => `${dates.weekdays[day]}s`))];
};
/** "£1.50 an hour more, weekends, 20:00 to 06:00" */
const describe = (rule: Rule) => {
  const extra =
    rule.basisPoints === null ? `${money(rule.amount ?? 0)} an hour` : percent(rule.basisPoints);
  const kinds = rule.segmentKinds.map((kind) => payKinds[kind].toLowerCase());
  if (rule.kind === 'base')
    return [`${extra}`, ...(kinds.length > 0 ? [`for ${list(kinds)}`] : [])].join(' ');
  if (rule.kind === 'flat')
    return `${money(rule.amount ?? 0)} for each ${
      rule.segmentKinds.length === 0 ? 'shift' : list(kinds.map((kind) => kind.replace(/s$/, '')))
    }`;
  if (rule.kind === 'overtime')
    return `${extra} more after ${length(rule.overtimeAfterMinutes ?? 0)} ${overtimePer[rule.overtimePer ?? 'week']}`;
  return [
    `${extra} more`,
    ...(rule.bankHolidays ? ['bank holidays'] : []),
    ...ruleDays(rule.days),
    ...(rule.fromTime && rule.toTime ? [`${rule.fromTime} to ${rule.toTime}`] : []),
    ...(kinds.length > 0 ? [list(kinds)] : []),
  ].join(', ');
};

export const bandNames: Record<WageBand, string> = {
  adult: '21 or over',
  age18to20: '18 to 20',
  under18: 'Under 18',
  apprentice: 'Apprentice',
};

export const pay = {
  tab: 'Pay',
  money,
  describe,
  job: 'Job',
  kinds: payKinds,

  start: 'Work out your pay',
  startHelp:
    'Tell the app what you are paid and when. It then estimates your pay before tax, and helps you check your payslip.',
  setUp: 'Set up my pay',
  calendarMonth:
    'Showing a calendar month. Say when your pay periods start, and it will match your payslip.',
  estimate: 'Estimated pay',
  estimateHelp: 'Before tax and other deductions. This is an estimate, not your payslip.',
  earned: 'Earned so far',
  payday: (date: string) => `Payday: ${dates.day(date)}`,
  nothing: 'No shifts in this pay period.',
  lines: 'How it adds up',
  lineNames: {
    basic: 'Basic pay',
    enhancement: 'Extra pay',
    overtime: 'Overtime',
    flat: 'Payment',
  },
  line: ({ kind, rate, minutes, count }: PayLine) =>
    kind === 'flat' ? `${count} at ${money(rate)}` : `${length(minutes)} at ${money(rate)} an hour`,
  leave: 'Leave, at your basic rate',
  leaveHelp:
    'Holiday pay can be higher than this, because regular overtime and extra rates should count towards it.',
  sick: (minutes: number) =>
    `${length(minutes)} off sick is not in this estimate. Your employer works out sick pay.`,
  needsRate: (date: string) => `The app needs your hourly rate for ${dates.dayAndYear(date)}.`,
  addRate: 'Add an hourly rate',
  myPay: 'My pay rates',

  wage: {
    name: 'Minimum wage',
    how: 'How this is checked',
    fine: (average: number, required: number) =>
      `Nothing stands out. ${money(average)} an hour on average. The minimum is ${money(required)}.`,
    short: (average: number, required: number, shortfall: number) =>
      `${money(average)} an hour on average. The minimum is ${money(required)}, so this looks ${money(shortfall)} short for the pay period.`,
    unknown: 'Minimum wage rates for this date are not in the app yet.',
    left: (amount: number) =>
      `${money(amount)} of flat payments is left out, because allowances do not count towards the minimum wage. If that money is meant to cover hours you were awake and working, ask your employer how they worked it out.`,
    rule: (band: string, rate: number) => [
      `The minimum wage for your age (${band}) is ${money(rate)} an hour. The rate is the one that applied on the first day of the pay period.`,
      'Only basic pay counts. Extra pay for nights, weekends, bank holidays and overtime does not, and nor does pay for breaks.',
      'Time asleep in a sleep-in does not count, if you have somewhere suitable to sleep and are expected to sleep for most of it. Time awake to work does. So do training your employer needs you to do, and travel between visits.',
      'Money taken from your pay for things like a uniform or tools can lower it too. This check does not include that.',
      'This check is for people paid by the hour. Salaried work follows different rules.',
    ],
    next: 'Check the hours and rates here first. Then ask your employer to explain your pay.',
  },

  setupTitle: 'My pay',
  rate: 'Hourly rate',
  rateHelp: 'Add a new one when it goes up. Pay before that date stays the same.',
  from: (date: string) => `From ${dates.dayAndYear(date)}`,
  until: (date: string) => `until ${dates.dayAndYear(date)}`,
  extras: 'Extra pay',
  extrasHelp: 'For nights, weekends, bank holidays, overtime, sleep-ins and being on call.',
  noExtras: 'None added yet.',
  addExtra: 'Add extra pay',

  sleepIns: 'Sleep-ins',
  sleepInPay: 'Besides any flat payment, my employer pays by the hour for',
  sleepInPays: {
    active: 'Only time awake working',
    all: 'The whole sleep-in',
    none: 'None of it',
  },
  bedroom: 'I have somewhere suitable to sleep',
  bedroomHelp: 'If not, the minimum wage covers the whole sleep-in.',
  details: 'How it is worked out',
  combine: 'When two kinds of extra pay cover the same hour',
  combines: { stack: 'I get both', highest: 'I get the higher one' },
  clocks: 'Nights when the clocks change',
  clockPays: { real: 'Paid for the real hours', flat: 'Paid the same as any night' },
  holidayPay: 'Holiday pay',
  holidayPays: {
    taken: 'Paid when I take leave',
    rolled_up: 'Added to every payslip',
    none: 'Leave it out of the estimate',
  },
  rolledUp: 'Holiday pay, added to each payslip',
  band: 'Your age, for the minimum wage',
  bandHelp: 'Use your age on the first day of the pay period.',
  paydayLabel: 'Payday for this pay period',
  paydayHelp: 'The app works out the others from this one.',
  addPayday: 'Add your payday',

  ruleTitles: {
    base: 'Hourly rate',
    enhancement: 'Extra rate',
    overtime: 'Overtime',
    flat: 'Flat payment',
  },
  whatFor: 'What is it for?',
  templates: {
    night: 'Nights',
    weekend: 'Weekends',
    saturday: 'Saturdays',
    sunday: 'Sundays',
    bankHoliday: 'Bank holidays',
    overtime: 'Overtime',
    sleep_in: 'Each sleep-in',
    on_call_home: 'Each on call at home',
    on_call_site: 'Each on call at work',
    shift: 'Each shift',
    other: 'Something else',
  },
  amount: 'Amount, in pounds',
  amountAnHour: 'Pounds an hour',
  extraAs: 'How is it paid?',
  extraKinds: { amount: 'Pounds on top of each hour', percent: 'A percentage on top' },
  extraAmount: 'Extra pounds an hour',
  extraAmountHelp: 'Only the extra. If you get £14 on a Sunday instead of £12.50, enter 1.50.',
  extraPercent: 'Extra percentage',
  extraPercentHelp: 'Time and a quarter is 25. Time and a half is 50. Double time is 100.',
  workKind: 'For which work?',
  allWork: 'All work',
  whenIsIt: 'When',
  days: 'Which days?',
  daysHelp: 'Pick none for every day.',
  eachShift: 'Each shift',
  onBankHolidays: 'Only on bank holidays',
  atTimes: 'Only at certain times',
  fromTime: 'From',
  toTime: 'Until',
  whole: 'The whole shift gets it',
  wholeHelp: 'If the shift starts in this time. Otherwise it is paid hour by hour.',
  per: 'Overtime starts after',
  pers: {
    day: 'Hours in a day',
    week: 'Hours in a week',
    month: 'Hours in a month',
    pay_period: 'Hours in a pay period',
  },
  after: 'How many hours?',
  useContract: (minutes: number) => `Use my contracted hours: ${length(minutes)} a week`,
  starts: 'Starts on',
  ends: 'Ends on',
  addEnd: 'Add an end date',
  badAmount: 'Enter an amount, such as 12.71.',
  badPercent: 'Enter a percentage between 0 and 500.',
  badAfter: 'Enter how many hours come first.',
  badDates: 'It ends before it starts.',
  changes: 'It is changing: add a new amount from a date',
  changeHelp: 'The old amount stops the day before, so earlier pay stays the same.',
  removeTitle: 'Delete this rate?',
  removeDetail: 'Estimates for earlier pay periods will change too. You can undo this.',

  payslip: 'Payslip check',
  payslipAdd: 'Check my payslip',
  payslipHelp: 'Type in a few numbers from your payslip, and compare them with your rota.',
  payslipOpen: 'Open the payslip check',
  payslipTitle: (from: string, to: string) => `Payslip for ${dates.day(from)} to ${dates.day(to)}`,
  slipHours: 'Hours on the payslip',
  slipHoursHelp: 'For example 37.5. Leave it empty if it is not shown.',
  slipGross: 'Gross pay',
  slipGrossHelp: 'The total before tax and other deductions.',
  slipDeductions: 'Deductions',
  slipDeductionsHelp: 'Only if you want to check that your payslip adds up.',
  addDeduction: 'Add a deduction',
  deductionName: 'Name, such as Tax',
  removeDeduction: (name: string) => `Remove ${name || 'this deduction'}`,
  slipNet: 'Net pay',
  slipNetHelp: 'What reached your bank account.',
  badHours: 'Hours need to be a number, such as 37.5.',
  badMoney: 'Amounts need to be a number, such as 1234.56.',
  compare: 'Compared with your rota',
  appSays: (total: number, minutes: number) =>
    `The app makes it ${money(total)} for ${length(minutes)}.`,
  results: {
    same: () => 'It matches to the penny.',
    rounding: ({ gross }: Comparison) =>
      `It is within ${Math.abs(gross) / 100}p, which is probably rounding.`,
    less: ({ gross }: Comparison) =>
      `Your payslip is ${money(Math.abs(gross))} less than the app expects. This is worth checking.`,
    more: ({ gross }: Comparison) => `Your payslip is ${money(gross)} more than the app expects.`,
  } satisfies Record<Comparison['result'], (comparison: Comparison) => string>,
  hoursDiffer: (minutes: number) =>
    minutes === 0
      ? 'The hours are the same.'
      : `The payslip has ${length(Math.abs(minutes))} ${minutes > 0 ? 'more' : 'less'} than your rota.`,
  explains: {
    shift_missing: (many) =>
      `The difference is the same as the pay for ${many ? 'any one of these shifts, so one' : 'this shift, so it'} may have been missed:`,
    change_missing: (many) =>
      `The difference is the same as what changed on ${many ? 'any one of these shifts' : 'this shift'}, such as a late finish:`,
    payment_missing: (many) =>
      `The difference is the same as ${many ? 'either of these payments, so one' : 'this payment, so it'} may have been left out:`,
    one_payment_missing: (many) =>
      `The difference is the same as one of ${many ? 'these payments' : 'this payment'}:`,
    shift_extra: (many) =>
      `The difference is the same as the pay for ${many ? 'one of these shifts' : 'this shift'}, marked as not worked:`,
    shift_from_before: (many) =>
      `The difference is the same as the pay for ${many ? 'one of these earlier shifts' : 'this earlier shift'}, so it may have been paid late:`,
    change_from_before: (many) =>
      `The difference is the same as what changed on ${many ? 'one of these earlier shifts' : 'this earlier shift'}, so it may have been paid late:`,
  } satisfies Record<Suspect['reason'], (many: boolean) => string>,
  explainsOr: 'Or it could be this:',
  lookFor: 'Common reasons',
  reasons: [
    'Overtime or a late finish paid in the next pay period',
    'A break that is unpaid, or paid, when the app has it the other way',
    'Sick pay, holiday pay or a correction from last time',
    'An extra rate that the app does not know about yet',
  ],
  addsUp: 'Gross pay, less the deductions, is the same as net pay.',
  doesNotAddUp: (takeHome: number) =>
    `Gross pay, less the deductions, comes to ${money(takeHome)}. That is not the net pay you entered.`,
  noEstimate: 'The app needs your hourly rate before it can compare.',
  shifts: 'Shifts in this pay period',
  deductionAmount: 'Amount',
  slipGuide: 'What to check on a payslip',
  slipChecker: 'SocialCareKit payslip checker',
  raise: 'How to raise a pay problem',
  savedSlip: (gross: number) => `Payslip saved: ${money(gross)}`,
  removeSlipTitle: 'Delete this payslip check?',
  removeSlipDetail: 'You can undo this.',
  bands: bandNames,
  bandRate: (band: WageBand, rates: MinimumWageRates['rates'] | null) =>
    rates ? `${money(rates[band])} now` : undefined,
  countShifts: (count: number) => times(count, 'shift'),
} as const;
