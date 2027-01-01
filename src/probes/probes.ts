// Phase 0 experiments (PLAN.md section 12). Delete this folder and the phone checks screen once
// the results in docs/decisions have been confirmed on real phones.
import {
  AndroidAudioContentType,
  AndroidAudioUsage,
  AndroidImportance,
  requestPermissionsAsync,
  SchedulableTriggerInputTypes,
  scheduleNotificationAsync,
  setNotificationChannelAsync,
} from 'expo-notifications';
import { Platform } from 'react-native';

import { londonMinutes } from '@/domain/time/london';
import { timeCases } from '@/domain/time/london.fixtures';
import { workedExamples, wrongExamples } from '@/domain/worked-examples.fixtures';
import { t } from '@/i18n/en-GB';
import { checkBackups } from '@/probes/backup-check';
import { openRota } from '@/services/calendar/phone';
import NextShiftWidget from '@/widgets/NextShiftWidget';

const ALARM_CHANNEL = 'loud-shift-alarms';

function store() {
  const database = openRota();
  database.execSync(
    'CREATE TABLE IF NOT EXISTS probe (key TEXT PRIMARY KEY, value TEXT NOT NULL);',
  );
  return {
    get: (key: string) =>
      database.getFirstSync<{ value: string }>('SELECT value FROM probe WHERE key = ?', key)?.value,
    set: (key: string, value: string) =>
      database.runSync('INSERT OR REPLACE INTO probe (key, value) VALUES (?, ?)', key, value),
  };
}

const clock = () => new Date().toLocaleTimeString('en-GB', { timeZone: 'Europe/London' });

async function time() {
  const wrong = timeCases.filter((c) => londonMinutes(c.date, c.start, c.end) !== c.minutes);
  return wrong.length === 0
    ? t.checks.timePass(timeCases.length)
    : t.checks.timeFail(wrong.map((c) => c.name).join(', '));
}

async function rules() {
  const wrong = wrongExamples();
  return wrong.length === 0
    ? t.checks.rulesPass(workedExamples.length)
    : t.checks.timeFail(wrong.join(', '));
}

async function databaseSurvives() {
  const probe = store();
  const first = probe.get('first') ?? new Date().toISOString();
  probe.set('first', first);
  return t.checks.databaseFirst(first);
}

async function alarm() {
  if (Platform.OS === 'android') {
    await setNotificationChannelAsync(ALARM_CHANNEL, {
      name: t.checks.alarmChannel,
      importance: AndroidImportance.MAX,
      sound: 'default',
      audioAttributes: {
        usage: AndroidAudioUsage.ALARM,
        contentType: AndroidAudioContentType.SONIFICATION,
      },
    });
  }
  const permission = await requestPermissionsAsync();
  if (!permission.granted) return t.checks.alarmDenied;
  await scheduleNotificationAsync({
    content: {
      title: t.checks.alarmTitle,
      body: t.checks.alarmBody,
      sound: 'default',
      interruptionLevel: 'timeSensitive',
    },
    trigger: {
      type: SchedulableTriggerInputTypes.DATE,
      date: new Date(Date.now() + 60_000),
      channelId: ALARM_CHANNEL,
      delivery: 'alarmClock',
    },
  });
  return t.checks.alarmSet;
}

async function widget() {
  const now = clock();
  NextShiftWidget.updateSnapshot({ title: t.widget.title, when: t.checks.widgetWhen(now) });
  return t.checks.widgetDone(now);
}

async function backup() {
  const { problem, seconds } = await checkBackups();
  return problem === null ? t.checks.backupPass(seconds) : t.checks.timeFail(problem);
}

export const probes = [
  { id: 'time', title: t.checks.time, run: time },
  { id: 'rules', title: t.checks.rules, run: rules },
  { id: 'database', title: t.checks.database, run: databaseSurvives },
  { id: 'alarm', title: t.checks.alarm, run: alarm },
  { id: 'widget', title: t.checks.widget, run: widget },
  { id: 'backup', title: t.checks.backup, hint: t.checks.backupHint, run: backup },
];
