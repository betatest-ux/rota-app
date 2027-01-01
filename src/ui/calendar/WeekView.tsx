import { useMemo } from 'react';
import { PanResponder, Pressable, StyleSheet, View } from 'react-native';

import { dateOf } from '@/domain/calendar/grid';
import { t } from '@/i18n/en-GB';
import { useLive, useOthers } from '@/services/calendar/CalendarProvider';
import { isBusy, readDays } from '@/services/calendar/days';
import { Text } from '@/ui/Text';
import { corner, minimumTarget, space, useTheme } from '@/ui/theme';

import { Entries } from './Entries';
import type { DayTaps } from './MonthView';
import type { Looks } from './useLooks';

/** `start` is the day number of the first day of the week. */
export function WeekView(
  props: DayTaps & { start: number; looks: Looks; onSwipe: (by: 1 | -1) => void },
) {
  const theme = useTheme();
  const { start, looks, today, chosen, hint, onDay, onHoldDay, onSwipe } = props;
  const days = useLive((store) => readDays(store, dateOf(start), dateOf(start + 6)), [start]);
  const othersOn = useOthers();
  const swipe = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, { dx, dy }) =>
          Math.abs(dx) > 24 && Math.abs(dx) > 2 * Math.abs(dy),
        onPanResponderRelease: (_, { dx }) => {
          if (Math.abs(dx) > 50) onSwipe(dx < 0 ? 1 : -1);
        },
      }),
    [onSwipe],
  );
  return (
    <View style={styles.week} {...swipe.panHandlers}>
      {days.map((day) => {
        const isChosen = chosen.has(day.date);
        const isToday = day.date === today;
        return (
          <View
            key={day.date}
            style={[
              styles.day,
              {
                backgroundColor: isChosen ? theme.tint : theme.background,
                borderColor: isChosen ? theme.primary : theme.line,
              },
            ]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.calendar.dayLabel(day.date, [
                ...(isToday ? [t.calendar.today] : []),
                ...(day.shifts.length === 0 ? [t.calendar.noShifts] : []),
              ])}
              accessibilityHint={hint}
              accessibilityState={{ selected: isChosen }}
              onPress={() => onDay(day.date)}
              onLongPress={() => onHoldDay(day.date)}
              style={styles.top}
            >
              <Text kind="strong">{t.dates.day(day.date)}</Text>
              {isToday ? (
                <View style={[styles.today, { backgroundColor: theme.accent }]}>
                  <Text kind="label" color={theme.onAccent}>
                    {t.calendar.today}
                  </Text>
                </View>
              ) : null}
              {isBusy(day) || othersOn(day.date).length > 0 ? null : (
                <Text kind="small" soft style={styles.empty}>
                  {t.calendar.weekEmpty}
                </Text>
              )}
            </Pressable>
            {isBusy(day) || othersOn(day.date).length > 0 ? (
              <Entries day={day} looks={looks} />
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  week: { gap: space.s },
  day: {
    borderWidth: 1,
    borderRadius: corner.m,
    paddingHorizontal: space.s,
    paddingBottom: space.s,
  },
  top: {
    minHeight: minimumTarget,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    alignContent: 'center',
    gap: space.s,
  },
  today: { borderRadius: 10, paddingHorizontal: space.s },
  empty: { marginLeft: 'auto' },
});
