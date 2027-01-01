import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, type ScrollViewInstance, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { dateOf, dayNumber, monthNumber, monthOf, weekStart } from '@/domain/calendar/grid';
import { t } from '@/i18n/en-GB';
import { useCalendar, useLive, useOthers } from '@/services/calendar/CalendarProvider';
import { readDays } from '@/services/calendar/days';
import { Button, IconButton } from '@/ui/Button';
import { Body, Card } from '@/ui/Card';
import { Choices } from '@/ui/Field';
import { BarText, Text } from '@/ui/Text';
import { AgendaView } from '@/ui/calendar/AgendaView';
import { Bar, type Brush, PaintBar, SelectBar } from '@/ui/calendar/Bars';
import { Entries } from '@/ui/calendar/Entries';
import { MonthView } from '@/ui/calendar/MonthView';
import { NextShiftCard } from '@/ui/calendar/NextShiftCard';
import { WeekView } from '@/ui/calendar/WeekView';
import { useLooks } from '@/ui/calendar/useLooks';
import { space, useTheme } from '@/ui/theme';
import { useNow, useToday } from '@/ui/useNow';

type CalendarView = 'month' | 'week' | 'list';
/** What tapping a day does. */
type Mode =
  | { kind: 'look' }
  | { kind: 'paint'; brush: Brush }
  | { kind: 'select'; dates: ReadonlySet<string> }
  | { kind: 'paste'; dates: string[]; wholeWeek: boolean };
/** Room for the date and the first shift. */
const ENOUGH = 170;
const LOOK: Mode = { kind: 'look' };
const NONE: ReadonlySet<string> = new Set();
const weekOf = (date: string, firstWeekday: number) => {
  const first = weekStart(dayNumber(date), firstWeekday);
  return Array.from({ length: 7 }, (_, i) => dateOf(first + i));
};

export default function CalendarScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { store, actions, backups, patterns } = useCalendar();
  const now = useNow();
  const today = useToday();
  const looks = useLooks();
  const firstWeekday = useLive((s) => s.setting('weekStart', 0));
  const undo = useLive((s) => s.nextUndo());
  const redo = useLive((s) => s.nextRedo());

  const [view, setView] = useState<CalendarView>('month');
  /** The day being looked at. The month or week around it is the one on show. */
  const [day, setDay] = useState(today);
  const [mode, setMode] = useState<Mode>(LOOK);
  const [message, setMessage] = useState<string | null>(null);
  const [remind, setRemind] = useState(() => backups.status().remind);
  // Somebody who was looking at today still wants today when they open the app in the morning.
  const [lastToday, setLastToday] = useState(today);
  if (lastToday !== today) {
    setLastToday(today);
    if (day === lastToday) setDay(today);
  }

  const month = monthNumber(day);
  const week = weekStart(dayNumber(day), firstWeekday);
  const showMonth = (next: number) =>
    setDay(next === monthNumber(today) ? today : `${monthOf(next)}-01`);
  const showWeek = useCallback((by: 1 | -1) => setDay((d) => dateOf(dayNumber(d) + by * 7)), []);
  const step = (by: 1 | -1) => (view === 'week' ? showWeek(by) : showMonth(month + by));

  const page = useRef<ScrollViewInstance>(null);
  /** How far down the page is, how much of it shows, and where the details of the day start. */
  const seen = useRef({ top: 0, height: 0, details: 0 });
  // On a small phone the details are below the edge, and a tap would seem to do nothing.
  const showDetails = () => {
    const { top: from, height, details } = seen.current;
    const needed = details + ENOUGH - height;
    if (height > 0 && needed > from) page.current?.scrollTo({ y: needed, animated: true });
  };

  const tapDay = (date: string) => {
    setMessage(null);
    if (mode.kind === 'look') {
      setDay(date);
      showDetails();
    }
    if (mode.kind === 'paint') {
      const { type, jobId } = mode.brush;
      if (type) actions.paint(type, jobId, date);
      else actions.rubOut([date]);
    }
    if (mode.kind === 'select') {
      const dates = new Set(mode.dates);
      if (!dates.delete(date)) dates.add(date);
      setMode({ kind: 'select', dates });
    }
    if (mode.kind === 'paste') {
      const to = mode.wholeWeek ? weekOf(date, firstWeekday)[0]! : date;
      setMessage(t.calendar.copied(actions.copyDays(mode.dates, to)));
      setMode(LOOK);
      setDay(date);
    }
  };
  const holdDay = (date: string) => {
    if (mode.kind === 'look') setMode({ kind: 'select', dates: new Set([date]) });
  };
  // The days are given functions that never change, so a tap does not draw every one of them again.
  const taps = useRef({ tapDay, holdDay });
  useEffect(() => {
    taps.current = { tapDay, holdDay };
  });
  const onDay = useCallback((date: string) => taps.current.tapDay(date), []);
  const onHoldDay = useCallback((date: string) => taps.current.holdDay(date), []);

  const startPainting = () => {
    const jobId = looks.jobs[0]?.id;
    if (!jobId) return;
    const type =
      looks.types.find((each) => !each.hidden && (each.jobId ?? jobId) === jobId) ?? null;
    if (view === 'list') setView('month');
    setMessage(null);
    setMode({ kind: 'paint', brush: { type, jobId } });
  };
  const changeView = (next: CalendarView) => {
    setView(next);
    if (next === 'list') setMode(LOOK);
  };

  const chosen = useMemo(
    () => (mode.kind === 'select' ? mode.dates : mode.kind === 'look' ? new Set([day]) : NONE),
    [mode, day],
  );
  const hint =
    mode.kind === 'paint'
      ? mode.brush.type
        ? t.calendar.willAdd(mode.brush.type.name)
        : t.calendar.willClear
      : undefined;
  const taken = { today, chosen, hint, onDay, onHoldDay, looks };
  const selected = [...(mode.kind === 'select' ? mode.dates : NONE)].sort();
  const selectedShifts = useLive(
    (s) => selected.flatMap((date) => s.shiftsBetween(date, date)),
    [selected.join()],
  );
  const othersOn = useOthers();
  const [shownDay] = useLive((s) => readDays(s, day, day), [day]);

  const unit = view === 'week' ? 'week' : 'month';
  const title =
    view === 'week' ? t.dates.week(dateOf(week), dateOf(week + 6)) : t.dates.month(monthOf(month));
  const top = (
    <>
      {message ? (
        <Text accessibilityLiveRegion="polite" kind="strong">
          {message}
        </Text>
      ) : null}
      {remind ? (
        <Card>
          <Body>{t.backup.remind}</Body>
          <View style={styles.row}>
            <Button grow label={t.backup.open} onPress={() => router.push('/backup')} />
            <Button
              kind="quiet"
              label={t.backup.remindLater}
              onPress={() => {
                backups.closeReminder();
                setRemind(false);
              }}
            />
          </View>
        </Card>
      ) : null}
      {mode.kind === 'look' ? <NextShiftCard now={now} today={today} looks={looks} /> : null}
    </>
  );

  return (
    <View
      style={[
        styles.screen,
        { backgroundColor: theme.background, paddingTop: insets.top },
        { paddingLeft: insets.left, paddingRight: insets.right },
      ]}
    >
      <BarText>
        <View style={styles.header}>
          {view === 'list' ? null : (
            <IconButton icon="left" label={t.calendar.previous[unit]} onPress={() => step(-1)} />
          )}
          <Text kind="heading" accessibilityLiveRegion="polite" style={styles.title}>
            {view === 'list' ? t.calendar.tab : title}
          </Text>
          {view === 'list' ? null : (
            <IconButton icon="right" label={t.calendar.next[unit]} onPress={() => step(1)} />
          )}
          <IconButton
            icon="undo"
            label={undo ? t.calendar.undo(t.lastChange(undo.label)) : t.calendar.nothingToUndo}
            disabled={!undo}
            onPress={() => {
              store.undo();
              patterns.fill();
            }}
          />
          {redo ? (
            <IconButton
              icon="redo"
              label={t.calendar.redo(t.lastChange(redo.label))}
              onPress={() => {
                store.redo();
                patterns.fill();
              }}
            />
          ) : null}
          <IconButton
            icon="search"
            label={t.calendar.search}
            onPress={() => router.push('/search')}
          />
        </View>
        <View style={[styles.row, styles.views]}>
          <Choices
            label={t.calendar.view}
            hideLabel
            value={view}
            onChange={changeView}
            options={(['month', 'week', 'list'] as const).map((value) => ({
              ...{ value, label: t.calendar.views[value] },
            }))}
          />
          {view === 'list' || day === today ? null : (
            <Button kind="quiet" label={t.calendar.today} onPress={() => setDay(today)} />
          )}
        </View>
      </BarText>

      {view === 'list' ? (
        <AgendaView today={today} looks={looks} header={<View style={styles.gap}>{top}</View>} />
      ) : (
        <ScrollView
          ref={page}
          contentContainerStyle={styles.content}
          scrollEventThrottle={64}
          onScroll={({ nativeEvent }) => {
            seen.current.top = nativeEvent.contentOffset.y;
          }}
          onLayout={({ nativeEvent }) => {
            seen.current.height = nativeEvent.layout.height;
          }}
        >
          {top}
          {view === 'month' ? (
            <MonthView
              {...taken}
              month={month}
              thisMonth={monthNumber(today)}
              firstWeekday={firstWeekday}
              onMonth={showMonth}
            />
          ) : (
            <WeekView {...taken} start={week} onSwipe={showWeek} />
          )}
          {mode.kind === 'look' ? (
            <View
              style={styles.gap}
              onLayout={({ nativeEvent }) => {
                seen.current.details = nativeEvent.layout.y;
              }}
            >
              <Text kind="heading">{t.dates.day(day)}</Text>
              {view === 'month' && shownDay ? <Entries day={shownDay} looks={looks} /> : null}
              {shownDay?.shifts.length ||
              shownDay?.appointments.length ||
              othersOn(day).length > 0 ? null : (
                <Body soft>{t.calendar.nothing}</Body>
              )}
              <View style={styles.row}>
                <Button
                  kind="secondary"
                  icon="add"
                  label={t.calendar.addShift}
                  onPress={() =>
                    router.push({ pathname: '/shift/[id]', params: { id: 'new', date: day } })
                  }
                />
                <Button
                  kind="secondary"
                  icon="add"
                  label={t.calendar.addAppointment}
                  onPress={() =>
                    router.push({ pathname: '/appointment/[id]', params: { id: 'new', date: day } })
                  }
                />
              </View>
            </View>
          ) : null}
        </ScrollView>
      )}

      {mode.kind === 'paint' ? (
        <PaintBar
          brush={mode.brush}
          looks={looks}
          onBrush={(brush) => setMode({ kind: 'paint', brush })}
          onDone={() => setMode(LOOK)}
        />
      ) : mode.kind === 'select' ? (
        <SelectBar
          count={selected.length}
          hasShifts={selectedShifts.length > 0}
          looks={looks}
          onWeek={() =>
            setMode({
              kind: 'select',
              dates: new Set([...mode.dates, ...weekOf(selected.at(-1) ?? day, firstWeekday)]),
            })
          }
          onCopy={() => setMode({ kind: 'paste', dates: selected, wholeWeek: false })}
          onClear={() => actions.rubOut(selected)}
          onType={(type) => actions.setType(selectedShifts, type)}
          onStatus={(status) => actions.setStatus(selectedShifts, status)}
          onDone={() => setMode(LOOK)}
        />
      ) : mode.kind === 'paste' ? (
        <Bar>
          <View style={styles.row}>
            <Text kind="strong" style={styles.grow} accessibilityLiveRegion="polite">
              {mode.wholeWeek ? t.calendar.pasteWeekHelp : t.calendar.pasteHelp}
            </Text>
            <Button kind="quiet" label={t.calendar.cancel} onPress={() => setMode(LOOK)} />
          </View>
        </Bar>
      ) : (
        <Bar>
          <View style={styles.row}>
            <Button grow icon="brush" label={t.calendar.addShifts} onPress={startPainting} />
            {view === 'week' ? (
              <Button
                kind="secondary"
                icon="copy"
                label={t.calendar.copyWeek}
                onPress={() =>
                  setMode({ kind: 'paste', dates: weekOf(day, firstWeekday), wholeWeek: true })
                }
              />
            ) : view === 'month' ? (
              <Button
                kind="secondary"
                icon="select"
                label={t.calendar.select}
                onPress={() => setMode({ kind: 'select', dates: NONE })}
              />
            ) : null}
          </View>
        </Bar>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.xs },
  title: { flex: 1, textAlign: 'center' },
  views: { paddingHorizontal: space.m - 4, paddingBottom: space.s, justifyContent: 'center' },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.s },
  grow: { flex: 1 },
  gap: { gap: space.s },
  content: {
    paddingHorizontal: space.m - 4,
    paddingBottom: space.l,
    gap: space.m - 4,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },
});
