import { Pressable, StyleSheet, View } from 'react-native';

import type { Row } from '@/db/store';
import type { Cycle } from '@/domain/patterns/pattern';
import { t } from '@/i18n/en-GB';
import { ShiftMark, lookOf } from '@/ui/ShiftMark';
import { Text } from '@/ui/Text';
import { space, useTheme } from '@/ui/theme';

const WEEK = [0, 1, 2, 3, 4, 5, 6];

/** Every day of the pattern. Tapping one gives it the chosen shift. */
export function CycleEditor(props: {
  cycle: Cycle;
  weeks: boolean;
  types: Row<'shift_type'>[];
  onDay: (index: number) => void;
}) {
  const theme = useTheme();
  const { cycle, weeks, types, onDay } = props;
  const rows = WEEK.length * Math.ceil(cycle.length / WEEK.length);
  return (
    <View style={styles.rows}>
      {weeks ? (
        <View style={styles.row} importantForAccessibility="no-hide-descendants">
          {t.dates.weekdays.map((name) => (
            <Text key={name} kind="small" soft maxFontSizeMultiplier={1.3} style={styles.weekday}>
              {name.slice(0, 3)}
            </Text>
          ))}
        </View>
      ) : null}
      {Array.from({ length: rows / WEEK.length }, (_, row) => (
        <View key={row} style={styles.row}>
          {WEEK.map((column) => {
            const index = row * WEEK.length + column;
            // Keeps the last row's days the same size as the others.
            if (index >= cycle.length)
              return <View key={column} style={[styles.day, styles.space]} />;
            const type = types.find(({ id }) => id === cycle[index]);
            const day = weeks
              ? t.patterns.weekDay(row + 1, t.dates.weekdays[column]!)
              : t.patterns.day(index + 1);
            return (
              <Pressable
                key={column}
                accessibilityRole="button"
                accessibilityLabel={`${day}, ${type?.name ?? t.patterns.dayOff}`}
                onPress={() => onDay(index)}
                style={[styles.day, { borderColor: theme.edge, backgroundColor: theme.surface }]}
              >
                <Text kind="small" soft maxFontSizeMultiplier={1.3} style={styles.number}>
                  {weeks ? (column === 0 ? row + 1 : ' ') : index + 1}
                </Text>
                {type ? <ShiftMark look={lookOf(type, undefined)} size="cell" /> : null}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  rows: { gap: space.xs },
  row: { flexDirection: 'row', gap: space.xs },
  weekday: { flex: 1, textAlign: 'center' },
  day: { flex: 1, height: 64, borderWidth: 1, borderRadius: 8, padding: 2, overflow: 'hidden' },
  space: { borderColor: 'transparent' },
  number: { textAlign: 'center', lineHeight: 20 },
});
