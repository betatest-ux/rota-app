import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { dateOf, dayNumber } from '@/domain/calendar/grid';
import { nextShift } from '@/domain/calendar/next';
import { t } from '@/i18n/en-GB';
import { useLive } from '@/services/calendar/CalendarProvider';
import { isOn } from '@/services/calendar/days';
import { ShiftMark } from '@/ui/ShiftMark';
import { Text } from '@/ui/Text';
import { corner, space, useTheme } from '@/ui/theme';

import type { Looks } from './useLooks';

export function NextShiftCard(props: { now: number; today: string; looks: Looks }) {
  const theme = useTheme();
  const { now, today, looks } = props;
  const day = dayNumber(today);
  const shifts = useLive(
    (store) =>
      store
        .shiftsBetween(dateOf(day - 3), dateOf(day + 120))
        .filter(({ status }) => isOn(status))
        // In date order, so the one wanted is always near the front.
        .slice(0, 24),
    [day],
  );
  const next = nextShift(shifts, now);
  if (!next) return null;
  const { shift, duty, started } = next;
  const look = looks.look(shift);
  const title = started ? t.calendar.onShift : t.calendar.nextShift;
  const when = started
    ? t.calendar.endsIn(duty.end - now)
    : t.calendar.startsIn(duty.start - now, dayNumber(shift.date) - day);
  const date = shift.date === today ? t.calendar.today : t.dates.day(shift.date);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[
        `${title}: ${look.name}`,
        ...[date, t.dates.spokenShiftTimes(shift.segments), when],
      ].join(', ')}
      onPress={() => router.push({ pathname: '/shift/[id]', params: { id: shift.id } })}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: theme.tint, opacity: pressed ? 0.8 : 1 },
      ]}
    >
      <ShiftMark look={look} status={shift.status} size="large" />
      <View style={styles.grow}>
        <Text kind="label" color={theme.onTint}>{`${title} · ${date}`}</Text>
        <Text kind="time" color={theme.onTint}>
          {t.dates.shiftTimes(shift.segments)}
        </Text>
        <Text kind="small" color={theme.onTint}>
          {when}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m - 4,
    borderRadius: corner.l,
    padding: space.m - 4,
  },
  grow: { flex: 1 },
});
