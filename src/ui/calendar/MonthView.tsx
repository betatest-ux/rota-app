import { memo, useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';

import { monthGrid, monthOf } from '@/domain/calendar/grid';
import { t } from '@/i18n/en-GB';
import { useLive, useOthers } from '@/services/calendar/CalendarProvider';
import { type Day, readDays } from '@/services/calendar/days';
import type { OtherEvent } from '@/services/phone-calendar/sync';
import { Icon } from '@/ui/Icon';
import { ShiftMark } from '@/ui/ShiftMark';
import { Text } from '@/ui/Text';
import { space, useTheme } from '@/ui/theme';

import { type Looks, describe } from './useLooks';

/** Shared by the month and the week, so that tapping a day does the same thing in both. */
export type DayTaps = {
  today: string;
  chosen: ReadonlySet<string>;
  /** Read out before the day is tapped. */
  hint?: string;
  onDay: (date: string) => void;
  onHoldDay: (date: string) => void;
};

const SHOWN = 2;

type CellProps = {
  day: Day;
  others: OtherEvent[];
  looks: Looks;
  outside: boolean;
  isToday: boolean;
  isChosen: boolean;
  hint?: string;
  onDay: (date: string) => void;
  onHoldDay: (date: string) => void;
};
const DayCell = memo(
  function DayCell(props: CellProps) {
    const theme = useTheme();
    const { day, others, looks, outside, isToday, isChosen, hint, onDay, onHoldDay } = props;
    const room = day.shifts.length > SHOWN ? SHOWN - 1 : SHOWN;
    const label = t.calendar.dayLabel(day.date, [
      ...(isToday ? [t.calendar.today] : []),
      ...(day.holiday ? [t.calendar.bankHoliday(day.holiday)] : []),
      ...(day.shifts.length === 0
        ? [t.calendar.noShifts]
        : day.shifts.map((shift) => describe(shift, looks, day.clashes.includes(shift.id)))),
      ...day.appointments.map(({ title }) => title),
      ...others.map(({ title }) => title),
    ]);
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={hint}
        accessibilityState={{ selected: isChosen }}
        onPress={() => onDay(day.date)}
        onLongPress={() => onHoldDay(day.date)}
        style={[
          styles.cell,
          { borderColor: isChosen ? theme.primary : theme.line },
          isChosen ? { backgroundColor: theme.tint } : { backgroundColor: theme.surface },
          // Told apart without fading, which would make them hard to read.
          outside && !isChosen && { backgroundColor: theme.background },
          outside && styles.outside,
        ]}
      >
        <View style={styles.cellTop}>
          <View style={[styles.number, isToday && { backgroundColor: theme.accent }]}>
            <Text
              kind="label"
              maxFontSizeMultiplier={1.3}
              color={isToday ? theme.onAccent : outside ? theme.textSoft : theme.text}
            >
              {Number(day.date.slice(8))}
            </Text>
          </View>
          {day.clashes.length > 0 ? (
            <Icon name="warning" size={14} color={theme.danger} />
          ) : day.holiday ? (
            <Icon name="bank" size={14} color={theme.primary} />
          ) : null}
        </View>
        <View style={styles.marks}>
          {day.shifts.slice(0, room).map((shift) => (
            <ShiftMark key={shift.id} look={looks.look(shift)} status={shift.status} size="cell" />
          ))}
          {day.shifts.length > room ? (
            <Text kind="small" maxFontSizeMultiplier={1.2} style={styles.more}>
              {t.calendar.more(day.shifts.length - room)}
            </Text>
          ) : null}
        </View>
        <View style={styles.dots}>
          {[...day.appointments, ...others].slice(0, 4).map(({ colour }, i) => (
            <View key={i} style={[styles.dot, { backgroundColor: colour }]} />
          ))}
        </View>
      </Pressable>
    );
  },
  // Painting one day must not draw the other 125 again.
  (a, b) =>
    a.day.date === b.day.date &&
    a.day.key === b.day.key &&
    a.day.holiday === b.day.holiday &&
    a.others === b.others &&
    a.looks === b.looks &&
    a.outside === b.outside &&
    a.isToday === b.isToday &&
    a.isChosen === b.isChosen &&
    a.hint === b.hint &&
    a.onDay === b.onDay &&
    a.onHoldDay === b.onHoldDay,
);

type PageProps = DayTaps & { month: number; firstWeekday: number; looks: Looks };
const MonthPage = memo(function MonthPage(props: PageProps & { width: number; onShow: boolean }) {
  const { onShow, month, firstWeekday, looks, width, today, chosen, hint, onDay, onHoldDay } =
    props;
  const grid = monthGrid(month, firstWeekday);
  const days = useLive((store) => readDays(store, grid[0]!, grid[41]!), [month, firstWeekday]);
  const othersOn = useOthers();
  const name = monthOf(month);
  return (
    <View
      // The months to each side are ready for a swipe. Screen readers must not wander into them.
      importantForAccessibility={onShow ? 'auto' : 'no-hide-descendants'}
      accessibilityElementsHidden={!onShow}
      aria-hidden={!onShow}
      style={[styles.page, { width }]}
    >
      {[0, 1, 2, 3, 4, 5].map((week) => (
        <View key={week} style={styles.week}>
          {days.slice(week * 7, week * 7 + 7).map((day) => (
            <DayCell
              key={day.date}
              {...{ day, looks, hint, onDay, onHoldDay }}
              others={othersOn(day.date)}
              outside={!day.date.startsWith(name)}
              isToday={day.date === today}
              isChosen={chosen.has(day.date)}
            />
          ))}
        </View>
      ))}
    </View>
  );
});

/** Ten years either way is further than anyone plans. */
const REACH = 120;

/** One month at a time. Swipe, or use the arrows above. */
export function MonthView(props: PageProps & { thisMonth: number; onMonth: (m: number) => void }) {
  const { thisMonth, month, onMonth, firstWeekday, ...page } = props;
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const list = useRef<FlatList<number>>(null);
  // Where the pages are centred. It must not move at midnight on the last day of the month.
  const [middle] = useState(thisMonth);
  const index = month - middle + REACH;
  const at = useRef(index);
  useEffect(() => {
    if (at.current === index) return;
    const far = Math.abs(at.current - index) > 1;
    at.current = index;
    list.current?.scrollToIndex({ index, animated: !far });
  }, [index]);
  const names = [...t.dates.weekdays.slice(firstWeekday), ...t.dates.weekdays].slice(0, 7);

  return (
    <View onLayout={(event) => setWidth(Math.floor(event.nativeEvent.layout.width))}>
      <View style={styles.week} importantForAccessibility="no-hide-descendants">
        {names.map((name) => (
          <Text key={name} kind="small" soft maxFontSizeMultiplier={1.3} style={styles.weekday}>
            {name.slice(0, 3)}
          </Text>
        ))}
      </View>
      {width > 0 ? (
        <FlatList
          // Turning the phone changes the width, and the list has to start again from there.
          key={width}
          ref={list}
          data={months}
          keyExtractor={String}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          initialScrollIndex={index}
          initialNumToRender={1}
          maxToRenderPerBatch={1}
          windowSize={3}
          getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          style={{ backgroundColor: theme.background }}
          extraData={props}
          onMomentumScrollEnd={({ nativeEvent }) => {
            const next = Math.round(nativeEvent.contentOffset.x / width);
            if (next === at.current) return;
            at.current = next;
            onMonth(middle + next - REACH);
          }}
          renderItem={({ item }) => (
            <MonthPage
              {...page}
              month={middle + item - REACH}
              firstWeekday={firstWeekday}
              width={width}
              onShow={item === index}
            />
          )}
        />
      ) : null}
    </View>
  );
}
const months = Array.from({ length: REACH * 2 + 1 }, (_, i) => i);

const styles = StyleSheet.create({
  page: { gap: 3 },
  week: { flexDirection: 'row', gap: 3 },
  weekday: { flex: 1, textAlign: 'center', paddingBottom: space.xs },
  cell: { flex: 1, height: 74, borderWidth: 1, borderRadius: 8, padding: 2, overflow: 'hidden' },
  outside: { borderStyle: 'dashed' },
  cellTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  number: {
    minWidth: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  marks: { flex: 1, gap: 2 },
  more: { textAlign: 'center', lineHeight: 16, fontSize: 13 },
  dots: { flexDirection: 'row', gap: 3, height: 7, justifyContent: 'center', alignItems: 'center' },
  dot: { width: 7, height: 7, borderRadius: 4 },
});
