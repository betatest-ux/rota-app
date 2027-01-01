import { StyleSheet, View } from 'react-native';

import { dateOf, dayNumber } from '@/domain/calendar/grid';
import type { Period } from '@/domain/time/periods';
import { t } from '@/i18n/en-GB';

import { IconButton } from './Button';
import { Text } from './Text';

/** Goes back and forward through weeks, pay periods or years. */
export function PeriodBar(props: {
  period: Period;
  label: string;
  onDate: (date: string) => void;
}) {
  const { period, label, onDate } = props;
  return (
    <View style={styles.bar}>
      <IconButton
        icon="left"
        label={t.hours.previous}
        onPress={() => onDate(dateOf(dayNumber(period.start) - 1))}
      />
      <Text kind="heading" style={styles.label} accessibilityLiveRegion="polite">
        {label}
      </Text>
      <IconButton
        icon="right"
        label={t.hours.next}
        onPress={() => onDate(dateOf(dayNumber(period.end) + 1))}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center' },
  label: { flex: 1, textAlign: 'center' },
});
