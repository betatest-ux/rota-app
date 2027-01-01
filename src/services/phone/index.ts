import * as Calendar from 'expo-calendar';
import * as ExpoCrypto from 'expo-crypto';
import * as Notifications from 'expo-notifications';
import {
  AndroidAudioContentType,
  AndroidAudioUsage,
  AndroidImportance,
  IosAuthorizationStatus,
} from 'expo-notifications';
import { Platform } from 'react-native';

import type { ReminderSound } from '@/db/schema';
import { t } from '@/i18n/en-GB';
import type { Notice } from '@/services/reminders/reminders';
import NextShiftWidget from '@/widgets/NextShiftWidget';
import WeekWidget from '@/widgets/WeekWidget';

import LoudAlarm from '../../../modules/loud-alarm';
import WidgetClock from '../../../modules/widget-clock';
import type { Bell, CalendarPort, NewEvent, Phone } from './types';

/* Everything here talks to the phone, and is replaced by a stand-in when testing. */

const android = Platform.OS === 'android';
const alarmKit = LoudAlarm?.isAvailable ? LoudAlarm : null;

Notifications.setNotificationHandler({
  // With the app open, a reminder still has to be seen and heard.
  handleNotification: async () => ({
    ...{ shouldShowBanner: true, shouldShowList: true },
    ...{ shouldPlaySound: true, shouldSetBadge: false },
  }),
});

/** So that a test is not cancelled as one we do not know. */
const OURS = 'rota:';
const soundFile = (sound: ReminderSound, loud: boolean) =>
  sound === 'phone' ? 'default' : `${sound}${loud ? '_long' : ''}.wav`;

/** Android fixes the sound when a channel is made, so each sound has its own. */
async function channelFor(sound: ReminderSound, loud: boolean): Promise<string> {
  const id = `${loud ? 'loud' : 'quiet'}-${sound}`;
  if (!android) return id;
  await Notifications.setNotificationChannelAsync(id, {
    name: t.reminders.channel(sound, loud),
    importance: loud ? AndroidImportance.MAX : AndroidImportance.HIGH,
    sound: soundFile(sound, loud),
    ...(loud && {
      vibrationPattern: [0, 600, 400, 600, 400, 600],
      audioAttributes: {
        usage: AndroidAudioUsage.ALARM,
        contentType: AndroidAudioContentType.SONIFICATION,
      },
    }),
  });
  return id;
}

async function schedule(identifier: string, notice: Omit<Notice, 'key'>): Promise<void> {
  const { title, body, loud, sound, at, open } = notice;
  await Notifications.scheduleNotificationAsync({
    identifier,
    content: {
      ...{ title, body, sound: soundFile(sound, loud) },
      ...{ interruptionLevel: loud ? 'timeSensitive' : 'active', data: { open } },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: new Date(at),
      channelId: await channelFor(sound, loud),
      // Phone makers that delay reminders to save battery leave alarm clocks alone.
      ...(loud && { delivery: 'alarmClock' }),
    },
  });
}

const notices: Bell = {
  waiting: async () =>
    (await Notifications.getAllScheduledNotificationsAsync())
      .map(({ identifier }) => identifier)
      .filter((id) => id.startsWith(OURS))
      .map((id) => id.slice(OURS.length)),
  set: (id, notice) => schedule(OURS + id, notice),
  cancel: (id) => Notifications.cancelScheduledNotificationAsync(OURS + id),
};
const alarmTitle = ({ title, body }: Pick<Notice, 'title' | 'body'>) => `${title}. ${body}`;
const alarms: Bell | null = alarmKit && {
  waiting: () => alarmKit.listAsync(),
  set: (id, notice) =>
    alarmKit.scheduleAsync(
      id,
      notice.at,
      alarmTitle(notice),
      t.reminders.stop,
      soundFile(notice.sound, true),
    ),
  cancel: (id) => alarmKit.cancelAsync(id),
};

/** A UUID that is the same for the same words, which is what AlarmKit wants. */
async function idFor(key: string): Promise<string> {
  const hex = await ExpoCrypto.digestStringAsync(ExpoCrypto.CryptoDigestAlgorithm.SHA256, key);
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20, 32),
  ]
    .join('-')
    .toLowerCase();
}

const allowed = ({ granted, ios }: Notifications.NotificationPermissionsStatus) =>
  granted || ios?.status === IosAuthorizationStatus.PROVISIONAL;

const text = (value: unknown) => (typeof value === 'string' ? value : '');
const two = (number: number) => String(number).padStart(2, '0');
/** Android keeps all-day events in UTC. An iPhone keeps them in the phone's own time. */
const wholeDay = (at: Date) =>
  android
    ? at.toISOString().slice(0, 10)
    : `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`;
const details = ({ title, notes, start, end }: NewEvent) => ({
  ...{ title, notes, startDate: new Date(start), endDate: new Date(end) },
  ...{ timeZone: 'Europe/London', allDay: false, alarms: [] },
});

const calendars: CalendarPort = {
  allowed: async () => (await Calendar.getCalendarPermissions()).granted,
  ask: async () => (await Calendar.requestCalendarPermissions()).granted,
  list: async () =>
    (await Calendar.getCalendars(Calendar.EntityTypes.EVENT)).map((each) => ({
      ...{ id: each.id, title: each.title, account: each.ownerAccount ?? each.source?.name ?? '' },
      ...{ colour: each.color ?? '#47585a', canChange: each.allowsModifications },
    })),
  events: async (calendarId, from, to) => {
    const calendar = await Calendar.ExpoCalendar.get(calendarId);
    return (await calendar.listEvents(new Date(from), new Date(to))).map((event) => {
      const [start, end] = [new Date(event.startDate), new Date(event.endDate)];
      return {
        ...{ id: event.id, title: text(event.title), notes: text(event.notes) },
        ...{ start: start.getTime(), end: end.getTime(), colour: calendar.color ?? '#47585a' },
        days: event.allDay
          ? {
              first: wholeDay(start),
              // The end is midnight at the start of the next day.
              last: wholeDay(new Date(Math.max(start.getTime(), end.getTime() - 1))),
            }
          : null,
      };
    });
  },
  add: async (calendarId, event) => {
    await (await Calendar.ExpoCalendar.get(calendarId)).createEvent(details(event));
  },
  change: async (_, eventId, event) => {
    await (await Calendar.ExpoCalendarEvent.get(eventId)).update(details(event));
  },
  remove: async (_, eventId) => {
    await (await Calendar.ExpoCalendarEvent.get(eventId)).delete();
  },
};

const widgetNames = { next: 'NextShiftWidget', week: 'WeekWidget' } as const;

export const phone: Phone = {
  ...{ notices, idFor, calendars },
  // Asking only says what was chosen before, unless it has never been asked.
  alarms: async () => (alarmKit && (await alarmKit.requestAsync()) ? alarms : null),
  loudness: android ? 'android' : alarmKit ? 'alarmKit' : 'quiet',
  remindersAllowed: async () => allowed(await Notifications.getPermissionsAsync()),
  askForReminders: async (loud) => {
    // Android only asks once there is a channel.
    await channelFor('phone', false);
    const granted = allowed(await Notifications.requestPermissionsAsync());
    if (loud) await alarmKit?.requestAsync();
    return granted;
  },
  testReminder: async (sound, loud) => {
    const { testTitle: title, testBody: body } = t.reminders;
    const notice = { title, body, loud, sound, at: Date.now() + 10_000 };
    if (loud && alarmKit && (await alarmKit.requestAsync())) {
      const sounds = soundFile(sound, true);
      await alarmKit.scheduleAsync(
        ExpoCrypto.randomUUID(),
        notice.at,
        title,
        t.reminders.stop,
        sounds,
      );
    } else await schedule('test', notice);
  },
  showWidgets: ({ next, week }) => {
    if (android) {
      // Android has no timeline of its own, so a small module of ours changes them on time.
      WidgetClock?.setTimeline(widgetNames.next, JSON.stringify(next));
      WidgetClock?.setTimeline(widgetNames.week, JSON.stringify(week));
      return;
    }
    const dated = <T>({ at, props }: { at: number; props: T }) => ({ date: new Date(at), props });
    NextShiftWidget.updateTimeline(next.map(dated));
    WeekWidget.updateTimeline(week.map(dated));
  },
  canAddWidgets: WidgetClock?.canAdd() ?? false,
  addWidget: (widget) => void WidgetClock?.add(widgetNames[widget]),
};

/** What to open when a reminder is tapped, and when one is tapped while the app is open. */
export function onReminderTapped(open: (target: NonNullable<Notice['open']>) => void): () => void {
  const show = (response: Notifications.NotificationResponse | null) => {
    const target = response?.notification.request.content.data?.open as Notice['open'] | undefined;
    if (target?.kind && target.id) open(target);
  };
  show(Notifications.getLastNotificationResponse());
  Notifications.clearLastNotificationResponse();
  const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
    show(response);
    Notifications.clearLastNotificationResponse();
  });
  return () => subscription.remove();
}
