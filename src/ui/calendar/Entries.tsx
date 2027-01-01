import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { differenceFrom } from '@/domain/hours/actual';
import { t } from '@/i18n/en-GB';
import type { Appointment, Day, Shift } from '@/services/calendar/days';
import { useOthers } from '@/services/calendar/CalendarProvider';
import type { OtherEvent } from '@/services/phone-calendar/sync';
import { Icon } from '@/ui/Icon';
import { ShiftMark } from '@/ui/ShiftMark';
import { Text } from '@/ui/Text';
import { corner, minimumTarget, space, useTheme } from '@/ui/theme';

import { type Looks, describe } from './useLooks';

export function ShiftRow(props: {
  shift: Shift;
  looks: Looks;
  clash?: boolean;
  /** For lists that are not already under a day. */
  withDate?: boolean;
}) {
  const theme = useTheme();
  const { shift, looks, clash = false, withDate } = props;
  const look = looks.look(shift);
  const jobName = looks.jobName(shift.jobId);
  const jobColour = looks.jobColour(shift.jobId);
  const spoken = describe(shift, looks, clash);
  const different = differenceFrom(shift, shift.actualSegments);
  const details = [
    withDate ? t.dates.dayAndYear(shift.date) : undefined,
    jobName,
    shift.status === 'planned' ? undefined : t.statuses[shift.status],
  ].filter((part) => part !== undefined);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={withDate ? `${t.dates.dayAndYear(shift.date)}, ${spoken}` : spoken}
      onPress={() => router.push({ pathname: '/shift/[id]', params: { id: shift.id } })}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: theme.surface, borderColor: theme.line, opacity: pressed ? 0.7 : 1 },
        jobColour !== undefined && { borderLeftWidth: 5, borderLeftColor: jobColour },
      ]}
    >
      <ShiftMark look={look} status={shift.status} size="large" />
      <View style={styles.grow}>
        <Text kind="strong">{look.name}</Text>
        <Text kind="time">{t.dates.shiftTimes(shift.segments)}</Text>
        {shift.segments.length > 1 ? (
          <Text kind="small" soft>
            {t.calendar.parts(shift.segments)}
          </Text>
        ) : null}
        {different ? <Text kind="small">{t.happened.summary(different)}</Text> : null}
        {details.length > 0 ? (
          <Text kind="small" soft>
            {details.join(' · ')}
          </Text>
        ) : null}
        {clash ? (
          <View style={styles.inline}>
            <Icon name="warning" size={18} color={theme.danger} />
            <Text kind="small" color={theme.danger} style={styles.grow}>
              {t.calendar.clash}
            </Text>
          </View>
        ) : null}
        {shift.note ? (
          <Text kind="small" soft numberOfLines={2}>
            {shift.note}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const appointmentTimes = ({ startTime, endTime }: Appointment) =>
  startTime && endTime ? t.dates.clockRange(startTime, endTime) : t.calendar.allDay;

export function AppointmentRow({ appointment }: { appointment: Appointment }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${appointment.title}, ${appointmentTimes(appointment)}`}
      onPress={() => router.push({ pathname: '/appointment/[id]', params: { id: appointment.id } })}
      style={({ pressed }) => [
        styles.row,
        styles.short,
        { backgroundColor: theme.surface, borderColor: theme.line, opacity: pressed ? 0.7 : 1 },
      ]}
    >
      <View style={[styles.dot, { backgroundColor: appointment.colour }]} />
      {appointment.icon ? <Icon name={appointment.icon} size={20} color={theme.text} /> : null}
      <View style={styles.grow}>
        <Text>{appointment.title}</Text>
        <Text kind="small" soft>
          {appointmentTimes(appointment)}
        </Text>
      </View>
    </Pressable>
  );
}

export function Holiday({ title }: { title: string }) {
  const theme = useTheme();
  return (
    <View style={styles.inline}>
      <Icon name="bank" size={18} color={theme.primary} />
      <Text kind="label" color={theme.primary} style={styles.grow}>
        {t.calendar.bankHoliday(title)}
      </Text>
    </View>
  );
}

/** From another calendar on the phone. It can only be changed there. */
function OtherRow({ event }: { event: OtherEvent }) {
  const theme = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={t.calendars.event(event.title, event.times)}
      style={[styles.row, styles.short, { borderColor: theme.line, borderStyle: 'dashed' }]}
    >
      <View style={[styles.dot, { backgroundColor: event.colour }]} />
      <View style={styles.grow}>
        <Text>{event.title}</Text>
        <Text kind="small" soft>
          {event.times ?? t.calendar.allDay}
        </Text>
      </View>
    </View>
  );
}

export function Entries({ day, looks }: { day: Day; looks: Looks }) {
  const others = useOthers()(day.date);
  return (
    <View style={styles.list}>
      {day.holiday ? <Holiday title={day.holiday} /> : null}
      {day.shifts.map((shift) => (
        <ShiftRow
          key={shift.id}
          shift={shift}
          looks={looks}
          clash={day.clashes.includes(shift.id)}
        />
      ))}
      {day.appointments.map((appointment) => (
        <AppointmentRow key={appointment.id} appointment={appointment} />
      ))}
      {others.map((event) => (
        <OtherRow key={event.key} event={event} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.s },
  row: {
    minHeight: minimumTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m - 4,
    borderWidth: 1,
    borderRadius: corner.m,
    padding: space.s,
  },
  short: { paddingHorizontal: space.m - 4 },
  grow: { flex: 1 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  dot: { width: 14, height: 14, borderRadius: 7 },
});
