import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import type { ReminderKind } from '@/db/schema';
import { t } from '@/i18n/en-GB';
import { useCalendar, useLive } from '@/services/calendar/CalendarProvider';
import type { Reminder } from '@/services/reminders/reminders';
import { Button } from '@/ui/Button';
import { Body, Card, LinkRow, Notice } from '@/ui/Card';
import { Screen } from '@/ui/Screen';
import type { IconName } from '@/ui/Icon';

const kinds: [ReminderKind, IconName][] = [
  ['shift', 'alarm'],
  ['payday', 'money'],
  ['pay_end', 'paperwork'],
  ['appointment', 'calendar'],
];

export default function RemindersScreen() {
  const { store, actions, keeper } = useCalendar();
  const reminders = useLive((each) => each.reminders());
  const types = useLive((each) => each.shiftTypes());
  const [allowed, setAllowed] = useState(true);
  useEffect(() => {
    const check = () => void keeper.phone.remindersAllowed().then(setAllowed, () => undefined);
    check();
    // They may have just come back from the phone's settings.
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => subscription.remove();
  }, [keeper, reminders.length]);

  const which = ({ kind, shiftTypeIds }: Reminder) =>
    kind !== 'shift'
      ? t.reminders.kinds[kind]
      : shiftTypeIds.length === 0
        ? t.reminders.allShifts
        : types
            .filter(({ id }) => shiftTypeIds.includes(id))
            .map(({ name }) => name)
            .join(', ');
  const add = (kind: ReminderKind) =>
    router.push({ pathname: '/reminder/[id]', params: { id: 'new', kind } });

  return (
    <Screen>
      {reminders.length > 0 && !allowed ? (
        <>
          <Notice>{t.reminders.denied}</Notice>
          <Button
            kind="secondary"
            label={t.reminders.openSettings}
            onPress={() => void Linking.openSettings()}
          />
        </>
      ) : null}
      {reminders.length === 0 ? (
        <Card>
          <Body>{t.reminders.none}</Body>
          <Button
            icon="bell"
            label={t.reminders.quick}
            onPress={() => {
              store.change('reminder', () =>
                store.save('reminder', {
                  ...{ id: actions.newId(), kind: 'shift', shiftTypeIds: [], jobId: null },
                  ...{ lead: { minutesBefore: 60 }, loud: false, sound: 'phone', enabled: true },
                }),
              );
              void keeper.phone.askForReminders(false).then(setAllowed, () => undefined);
            }}
          />
        </Card>
      ) : (
        <Card title={t.reminders.title}>
          {reminders.map((reminder) => (
            <LinkRow
              key={reminder.id}
              icon={reminder.loud ? 'alarm' : 'bell'}
              label={t.reminders.lead(reminder.lead)}
              detail={[
                which(reminder),
                ...(reminder.loud ? [t.reminders.loud] : []),
                ...(reminder.enabled ? [] : [t.reminders.off]),
              ].join(' · ')}
              onPress={() =>
                router.push({ pathname: '/reminder/[id]', params: { id: reminder.id } })
              }
            />
          ))}
        </Card>
      )}
      <Card title={t.reminders.add}>
        {kinds.map(([kind, icon]) => (
          <LinkRow
            key={kind}
            icon={icon}
            label={t.reminders.kinds[kind]}
            detail={t.reminders.kindHelp[kind]}
            onPress={() => add(kind)}
          />
        ))}
      </Card>
      <Body soft>{t.reminders.limits}</Body>
      <Body soft>{t.reminders.honest}</Body>
    </Screen>
  );
}
