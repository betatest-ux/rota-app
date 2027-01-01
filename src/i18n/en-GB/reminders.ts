import type { ReminderKind, ReminderSound } from '@/db/schema';
import type { Lead } from '@/domain/reminders/plan';
import { daysBetween } from '@/domain/time/periods';

import * as dates from './dates';

/** "today", "tomorrow" or "on Friday 8 January", for somebody reading it on `from`. */
const dayWord = (from: string, date: string) => {
  const days = daysBetween(from, date);
  return days === 0 ? 'today' : days === 1 ? 'tomorrow' : `on ${dates.day(date)}`;
};
const lead = (lead: Lead) =>
  'minutesBefore' in lead
    ? `${dates.length(lead.minutesBefore)} before`
    : `${leadDays(lead.daysBefore)} at ${dates.spokenTime(lead.time)}`;
const leadDays = (days: number) =>
  days === 0 ? 'On the day' : days === 1 ? 'The day before' : `${days} days before`;

export const reminders = {
  title: 'Reminders',
  kinds: {
    shift: 'Before a shift',
    appointment: 'Before an appointment',
    payday: 'Payday',
    pay_end: 'End of the pay period',
  } satisfies Record<ReminderKind, string>,
  kindHelp: {
    shift: 'You can add more than one, such as an earlier one for early shifts.',
    appointment: 'For all-day appointments, choose a time on the day or before.',
    payday: 'Uses the payday you entered for each job.',
    pay_end: 'A nudge to check your hours and hand in any timesheet.',
  } satisfies Record<ReminderKind, string>,

  lead,
  none: 'You have no reminders yet.',
  quick: 'Remind me 1 hour before every shift',
  add: 'Add a reminder',
  edit: 'Reminder',
  allShifts: 'every shift',
  off: 'Turned off',
  on: 'On',

  denied: 'Notifications are turned off for this app, so nothing will remind you.',
  openSettings: 'Open phone settings',
  limits:
    'The app sets your next few weeks of reminders each time you open it. Shifts marked as leave, sick, cancelled or swapped have no reminder.',
  honest: 'Keep another alarm for shifts you must not miss. Some phones stop apps to save battery.',

  job: 'Job',
  allJobs: 'All jobs',
  which: 'Which shifts?',
  whichAll: 'Every shift',
  whichSome: 'Only some types',
  noneChosen: 'Choose at least one shift type.',
  when: 'When?',
  before: 'Before it starts',
  clock: 'At a set time',
  howLong: 'How long before?',
  leads: dates.length,
  otherLead: 'Another length',
  minutes: 'Minutes before',
  badMinutes: 'Enter 1 to 2,880 minutes. That is two days.',
  day: 'Which day?',
  leadDays,
  time: 'Time',

  loud: 'Loud alarm',
  loudHelp: {
    android: 'Uses your alarm volume, so it rings when your phone is on silent.',
    alarmKit: 'Rings when your iPhone is on silent or in a Focus.',
    quiet:
      'Your iPhone needs iOS 26 or later to ring on silent. Until then, this makes a longer sound that stays quiet in silent mode.',
  },
  sound: 'Sound',
  sounds: {
    phone: "My phone's own sound",
    chime: 'Soft chime',
    bells: 'Two bells',
    beeps: 'Beeps',
  } satisfies Record<ReminderSound, string>,
  test: 'Try it in 10 seconds',
  testSet: 'Set. Lock your phone and wait.',
  stop: 'Stop',
  testTitle: 'This is a test',
  testBody: 'Your reminders will look and sound like this.',
  next: (at: string, what: string) => `Next one: ${at}. It will say “${what}”.`,
  noNext: 'Nothing coming up needs this reminder.',
  needsPay: 'Add your pay periods and payday on the Pay tab first.',
  remove: 'Delete this reminder',
  removeTitle: 'Delete this reminder?',
  removeDetail: 'You can undo this.',

  channel: (sound: ReminderSound, loud: boolean) =>
    `${loud ? 'Loud alarms' : 'Reminders'}: ${reminders.sounds[sound].toLowerCase()}`,
  notice: {
    shift: (name: string, from: string, date: string) => `${name} ${dayWord(from, date)}`,
    appointment: (title: string, from: string, date: string) => `${title} ${dayWord(from, date)}`,
    payday: (from: string, date: string) => `Payday ${dayWord(from, date)}`,
    paydayBody: (job: string) => `${job}. Check your payslip against your hours.`,
    payEnd: (from: string, date: string) => `Pay period ends ${dayWord(from, date)}`,
    payEndBody: (job: string) => `${job}. Check your hours, and hand in any timesheet.`,
    refresh: 'Open your rota',
    refreshBody: 'Your reminders are about to run out. Open the app to set the next ones.',
  },
};
