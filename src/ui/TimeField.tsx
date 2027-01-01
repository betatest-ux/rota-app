import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import * as dates from '@/i18n/en-GB/dates';
import { t } from '@/i18n/en-GB';

import { Text } from './Text';
import { corner, minimumTarget, space, useTheme } from './theme';

const two = (number: number) => String(number).padStart(2, '0');
/* The phone's picker works in the phone's own time zone. Only the clock face or the calendar day is
 * read from it, so a phone set to another time zone gives the same answer. */
const fromTime = (time: string) =>
  new Date(2001, 0, 15, Number(time.slice(0, 2)), Number(time.slice(3)));
const toTime = (date: Date) => `${two(date.getHours())}:${two(date.getMinutes())}`;
const fromDay = (day: string) =>
  new Date(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8)), 12);
const toDay = (date: Date) =>
  `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;

type Props = { label: string; value: string; onChange: (value: string) => void };

function Picker(props: Props & { mode: 'date' | 'time' }) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const { label, value, onChange, mode } = props;
  const time = mode === 'time';
  const picker = (
    <DateTimePicker
      mode={mode}
      value={time ? fromTime(value) : fromDay(value)}
      is24Hour
      accentColor={theme.primary}
      display={Platform.OS === 'ios' ? 'compact' : 'default'}
      presentation="dialog"
      positiveButton={{ label: t.edit.ok }}
      negativeButton={{ label: t.edit.cancel }}
      onDismiss={() => setOpen(false)}
      onValueChange={(_, chosen) => {
        setOpen(false);
        onChange(time ? toTime(chosen) : toDay(chosen));
      }}
    />
  );
  if (Platform.OS === 'ios') {
    return (
      <View style={styles.field} accessibilityLabel={label}>
        <Text kind="label">{label}</Text>
        {picker}
      </View>
    );
  }
  const shown = time ? value : dates.dayAndYear(value);
  return (
    <View style={styles.field}>
      <Text kind="label" importantForAccessibility="no">
        {label}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${time ? dates.spokenTime(value) : shown}`}
        onPress={() => setOpen(true)}
        style={[styles.box, { backgroundColor: theme.surface, borderColor: theme.edge }]}
      >
        <Text kind={time ? 'time' : 'strong'}>{shown}</Text>
      </Pressable>
      {open ? picker : null}
    </View>
  );
}

export const TimeField = (props: Props) => <Picker mode="time" {...props} />;
export const DateField = (props: Props) => <Picker mode="date" {...props} />;

const styles = StyleSheet.create({
  field: { gap: space.xs + 2, flexGrow: 1, minWidth: 110, alignItems: 'stretch' },
  box: {
    minHeight: minimumTarget,
    borderWidth: 1,
    borderRadius: corner.s,
    paddingHorizontal: space.m - 4,
    justifyContent: 'center',
  },
});
