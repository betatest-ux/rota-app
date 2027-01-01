import { StyleSheet, View } from 'react-native';

import { dateOf, dayNumber, weekStart, weekdayOf } from '@/domain/calendar/grid';
import { t } from '@/i18n/en-GB';
import { useCalendar } from '@/services/calendar/CalendarProvider';
import type { PatternPreview as Preview } from '@/services/calendar/patterns';
import { Body, Card } from '@/ui/Card';
import { ShiftMark } from '@/ui/ShiftMark';
import { Text } from '@/ui/Text';
import type { Looks } from '@/ui/calendar/useLooks';
import { space, useTheme } from '@/ui/theme';

const WEEKS = [0, 1, 2, 3, 4, 5];
const DAYS = [0, 1, 2, 3, 4, 5, 6];
const SHOWN = 2;

/** What a change would do, in words. */
export function changeWords(preview: Preview): string[] {
  const { add, remove, replace, kept, taken } = preview;
  const lines = [
    add.length > 0 && t.patterns.adds(add.length),
    replace.length > 0 && t.patterns.swaps(replace.length),
    remove.length > 0 && t.patterns.removes(remove.length),
    kept.length > 0 && t.patterns.keeps(kept.length),
    taken.length > 0 && t.patterns.taken(taken.length),
  ].filter((line) => line !== false);
  return add.length + replace.length + remove.length > 0 ? lines : [t.patterns.nothing, ...lines];
}

/** The first six weeks as they would be, other shifts included, and what changes after that. */
export function PatternPreview(props: {
  preview: Preview;
  looks: Looks;
  firstWeekday: number;
  isNew: boolean;
}) {
  const theme = useTheme();
  const { patterns } = useCalendar();
  const { preview, looks, firstWeekday, isNew } = props;
  const { from } = preview.draft;
  const first = weekStart(dayNumber(from), firstWeekday);
  const shifts = patterns.show(preview, dateOf(first), dateOf(first + 7 * WEEKS.length - 1));
  return (
    <Card title={t.patterns.preview}>
      <View style={styles.row} importantForAccessibility="no-hide-descendants">
        {DAYS.map((day) => (
          <Text key={day} kind="small" soft maxFontSizeMultiplier={1.3} style={styles.weekday}>
            {t.dates.weekdays[weekdayOf(first + day)]!.slice(0, 3)}
          </Text>
        ))}
      </View>
      {WEEKS.map((week) => (
        <View key={week} style={styles.row}>
          {DAYS.map((day) => {
            const date = dateOf(first + week * 7 + day);
            const here = shifts.filter((shift) => shift.date === date);
            const changed = here.some(({ isNew: each }) => each);
            const names = here.map((shift) =>
              [
                looks.look(shift).name,
                shift.status === 'planned' ? null : t.statuses[shift.status],
                shift.isNew ? t.patterns.new : null,
              ]
                .filter(Boolean)
                .join(', '),
            );
            return (
              <View
                key={day}
                accessible
                accessibilityLabel={t.calendar.dayLabel(
                  date,
                  names.length > 0 ? names : [t.calendar.noShifts],
                )}
                style={[
                  styles.day,
                  { borderColor: changed ? theme.primary : theme.line },
                  changed && styles.changed,
                ]}
              >
                <Text kind="small" maxFontSizeMultiplier={1.3} style={styles.number}>
                  {Number(date.slice(8))}
                </Text>
                {here.slice(0, SHOWN).map((shift, i) => (
                  <ShiftMark key={i} look={looks.look(shift)} status={shift.status} size="cell" />
                ))}
              </View>
            );
          })}
        </View>
      ))}
      <Text kind="small" soft>
        {t.patterns.outlined}
      </Text>
      <View accessibilityLiveRegion="polite" style={styles.words}>
        {changeWords(preview).map((line) => (
          <Body key={line}>{line}</Body>
        ))}
        {isNew ? null : <Body>{t.patterns.past(from)}</Body>}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 3 },
  weekday: { flex: 1, textAlign: 'center' },
  day: { flex: 1, height: 58, borderWidth: 1, borderRadius: 8, padding: 2, overflow: 'hidden' },
  changed: { borderWidth: 3, padding: 0 },
  number: { textAlign: 'center', lineHeight: 18, fontSize: 13 },
  words: { gap: space.xs },
});
