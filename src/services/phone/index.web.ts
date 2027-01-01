/* Only for looking at screens in a browser while building them. Nothing here reaches a phone. */
import type { Notice } from '@/services/reminders/reminders';

import type { ListedCalendar, Phone } from './types';

let allowed = false;
const list: ListedCalendar[] = [
  { id: '1', title: 'Home', account: 'iCloud', colour: '#1f7a8c', canChange: true },
  { id: '2', title: 'My rota', account: 'Google', colour: '#8e5572', canChange: true },
  { id: '3', title: 'UK holidays', account: 'Google', colour: '#47585a', canChange: false },
];
const hour = 3_600_000;
const swimming = () => {
  const start = Math.ceil(Date.now() / (24 * hour)) * 24 * hour - 6 * hour;
  return [
    {
      ...{ id: 'swim', title: 'Swimming with the children', notes: '', start, end: start + hour },
      ...{ days: null, colour: '#1f7a8c' },
    },
  ];
};
const nothing = async () => undefined;
export const phone: Phone = {
  notices: { waiting: async () => [], set: nothing, cancel: nothing },
  alarms: async () => null,
  idFor: async (key) => key,
  loudness: 'android',
  remindersAllowed: async () => true,
  askForReminders: async () => true,
  testReminder: nothing,
  showWidgets: () => undefined,
  canAddWidgets: true,
  addWidget: () => undefined,
  calendars: {
    allowed: async () => allowed,
    ask: async () => (allowed = true),
    list: async () => list,
    events: async (id) => (id === '1' ? swimming() : []),
    ...{ add: nothing, change: nothing, remove: nothing },
  },
};
export const onReminderTapped = (_open: (target: NonNullable<Notice['open']>) => void) => () =>
  undefined;
