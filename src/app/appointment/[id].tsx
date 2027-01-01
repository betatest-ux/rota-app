import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { NewRow } from '@/db/store';
import { t } from '@/i18n/en-GB';
import { useCalendar } from '@/services/calendar/CalendarProvider';
import { Button } from '@/ui/Button';
import { Body, Notice } from '@/ui/Card';
import { ColourPicker } from '@/ui/ColourPicker';
import { Field, NotesField, SwitchRow } from '@/ui/Field';
import { IconPicker } from '@/ui/IconPicker';
import { Screen } from '@/ui/Screen';
import { DateField, TimeField } from '@/ui/TimeField';
import { space } from '@/ui/theme';
import { useLeaveCheck } from '@/ui/useLeaveCheck';
import { useToday } from '@/ui/useNow';

export default function AppointmentScreen() {
  const { id, date } = useLocalSearchParams<{ id: string; date?: string }>();
  const { store, actions } = useCalendar();
  const today = useToday();
  const isNew = id === 'new';
  const [first] = useState((): NewRow<'appointment'> | null => {
    if (!isNew) return store.get('appointment', id) ?? null;
    const on = date ?? today;
    return {
      ...{ id: actions.newId(), title: '', startDate: on, endDate: on, colour: '#1c6dd0' },
      ...{ startTime: '10:00', endTime: '11:00', icon: null, note: null },
    };
  });
  const [row, setRow] = useState(first);
  const leave = useLeaveCheck(JSON.stringify(row) !== JSON.stringify(first));
  if (!row) {
    return (
      <Screen>
        <Body>{t.edit.gone}</Body>
      </Screen>
    );
  }
  const change = (part: Partial<NewRow<'appointment'>>) => setRow({ ...row, ...part });
  const { startDate, endDate, startTime, endTime } = row;
  const backwards =
    endDate < startDate ||
    (endDate === startDate && !!startTime && !!endTime && endTime < startTime);

  return (
    <Screen
      footer={
        <>
          {isNew ? null : (
            <Button
              kind="danger"
              icon="bin"
              label={t.edit.remove}
              onPress={() => {
                leave();
                store.change('removeAppointment', () => store.remove('appointment', row.id));
                router.back();
              }}
            />
          )}
          <Button
            grow
            label={t.edit.save}
            disabled={backwards || row.title.trim() === ''}
            onPress={() => {
              leave();
              store.change('appointment', () =>
                store.save('appointment', { ...row, title: row.title.trim() }),
              );
              router.back();
            }}
          />
        </>
      }
    >
      <Stack.Screen options={{ title: isNew ? t.edit.newAppointment : t.edit.appointment }} />
      <Field
        label={t.edit.title}
        help={t.edit.appointmentHelp}
        value={row.title}
        onChangeText={(title) => change({ title })}
        maxLength={120}
      />
      <SwitchRow
        label={t.edit.allDay}
        value={!startTime}
        onChange={(allDay) =>
          change(
            allDay ? { startTime: null, endTime: null } : { startTime: '10:00', endTime: '11:00' },
          )
        }
      />
      <View style={styles.row}>
        <DateField
          label={t.edit.firstDay}
          value={startDate}
          onChange={(next) => change({ startDate: next, ...(endDate < next && { endDate: next }) })}
        />
        {startTime ? (
          <TimeField
            label={t.edit.start}
            value={startTime}
            onChange={(next) => change({ startTime: next })}
          />
        ) : null}
      </View>
      <View style={styles.row}>
        <DateField
          label={t.edit.lastDay}
          value={endDate}
          onChange={(next) => change({ endDate: next })}
        />
        {endTime ? (
          <TimeField
            label={t.edit.end}
            value={endTime}
            onChange={(next) => change({ endTime: next })}
          />
        ) : null}
      </View>
      {backwards ? <Notice>{t.edit.badAppointment}</Notice> : null}
      <ColourPicker value={row.colour} onChange={(colour) => change({ colour })} />
      <IconPicker value={row.icon ?? null} onChange={(icon) => change({ icon })} />
      <NotesField
        value={row.note ?? ''}
        onChangeText={(note) => change({ note: note === '' ? null : note })}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.m },
});
