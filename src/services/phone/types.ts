import type { ReminderSound } from '@/db/schema';
import type { Notice } from '@/services/reminders/reminders';
import type { readWidgets } from '@/services/widgets/widgets';

/** Enough to be sure it is the same calendar. On another phone the same id can be another one. */
export type PhoneCalendar = { id: string; title: string; account: string };
export type ListedCalendar = PhoneCalendar & { colour: string; canChange: boolean };
export type PhoneEvent = {
  id: string;
  title: string;
  notes: string;
  /** Milliseconds since 1970. */
  start: number;
  end: number;
  /** The first and last day of an all-day event. Null if it has times. */
  days: { first: string; last: string } | null;
  colour: string;
};
export type NewEvent = Pick<PhoneEvent, 'title' | 'notes' | 'start' | 'end'>;
export type CalendarPort = {
  allowed: () => Promise<boolean>;
  ask: () => Promise<boolean>;
  list: () => Promise<ListedCalendar[]>;
  events: (calendarId: string, from: number, to: number) => Promise<PhoneEvent[]>;
  add: (calendarId: string, event: NewEvent) => Promise<void>;
  change: (calendarId: string, eventId: string, event: NewEvent) => Promise<void>;
  remove: (calendarId: string, eventId: string) => Promise<void>;
};

/** One way a phone can remind somebody. */
export type Bell = {
  /** The ids waiting to go off. */
  waiting: () => Promise<string[]>;
  set: (id: string, notice: Notice) => Promise<void>;
  cancel: (id: string) => Promise<void>;
};
/** Whether this phone can ring on silent: always, with AlarmKit, or not at all. */
export type Loudness = 'android' | 'alarmKit' | 'quiet';
export type Phone = {
  notices: Bell;
  /** AlarmKit, if this phone has it and the user allows it. */
  alarms: () => Promise<Bell | null>;
  idFor: (key: string) => Promise<string>;
  loudness: Loudness;
  /** Whether reminders are allowed. `loud` also asks for AlarmKit where there is one. */
  remindersAllowed: () => Promise<boolean>;
  askForReminders: (loud: boolean) => Promise<boolean>;
  testReminder: (sound: ReminderSound, loud: boolean) => Promise<void>;
  showWidgets: (widgets: ReturnType<typeof readWidgets>) => void;
  /** Android can offer to put a widget on the home screen. */
  canAddWidgets: boolean;
  addWidget: (widget: 'next' | 'week') => void;
  calendars: CalendarPort;
};
