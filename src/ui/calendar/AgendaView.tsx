import { type ReactElement, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';

import { dateOf, dayNumber } from '@/domain/calendar/grid';
import { t } from '@/i18n/en-GB';
import { useLive, useOthers } from '@/services/calendar/CalendarProvider';
import { isBusy, readDays } from '@/services/calendar/days';
import { Button } from '@/ui/Button';
import { Text } from '@/ui/Text';
import { space } from '@/ui/theme';

import { Entries } from './Entries';
import type { Looks } from './useLooks';

const STEP = 90;

/** Everything from today on, one day after another. It reads further as you scroll. */
export function AgendaView(props: { today: string; looks: Looks; header: ReactElement }) {
  const { today, looks, header } = props;
  const [range, setRange] = useState({ back: 0, on: STEP });
  const first = dayNumber(today);
  const othersOn = useOthers();
  const days = useLive(
    (store) =>
      readDays(store, dateOf(first - range.back), dateOf(first + range.on)).filter(
        (day) => isBusy(day) || othersOn(day.date).length > 0,
      ),
    [first, range, othersOn],
  );
  return (
    <FlatList
      data={days}
      keyExtractor={(day) => day.date}
      contentContainerStyle={styles.content}
      maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
      initialNumToRender={6}
      windowSize={7}
      onEndReached={() => setRange((now) => ({ ...now, on: now.on + STEP }))}
      ListHeaderComponent={
        <View style={styles.header}>
          {header}
          <Button
            kind="quiet"
            icon="up"
            label={t.calendar.earlier}
            onPress={() => setRange((now) => ({ ...now, back: now.back + STEP }))}
          />
        </View>
      }
      ListEmptyComponent={<Text soft>{t.calendar.listEmpty}</Text>}
      renderItem={({ item }) => (
        <View style={styles.day}>
          <Text kind="heading">
            {item.date === today
              ? `${t.calendar.today}, ${t.dates.day(item.date)}`
              : item.date.slice(0, 4) === today.slice(0, 4)
                ? t.dates.day(item.date)
                : t.dates.dayAndYear(item.date)}
          </Text>
          <Entries day={item} looks={looks} />
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  content: {
    padding: space.m - 4,
    paddingBottom: space.l,
    gap: space.m,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },
  header: { gap: space.s },
  day: { gap: space.s },
});
