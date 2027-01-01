import { Pressable, StyleSheet, View } from 'react-native';

import { t } from '@/i18n/en-GB';
import { Labelled } from '@/ui/Field';
import { Text } from '@/ui/Text';
import { corner, minimumTarget, space, useTheme } from '@/ui/theme';

/** Any days of the week, where 0 is Monday. Picking none means every day. */
export function DayPicker(props: {
  label: string;
  help?: string;
  value: number[];
  onChange: (days: number[]) => void;
}) {
  const theme = useTheme();
  const { label, help, value, onChange } = props;
  return (
    <Labelled label={label} help={help}>
      <View style={styles.days}>
        {t.dates.weekdays.map((name, day) => {
          const checked = value.includes(day);
          return (
            <Pressable
              key={name}
              accessibilityRole="checkbox"
              accessibilityState={{ checked }}
              accessibilityLabel={name}
              onPress={() =>
                onChange(checked ? value.filter((each) => each !== day) : [...value, day].sort())
              }
              style={({ pressed }) => [
                styles.day,
                { opacity: pressed ? 0.7 : 1 },
                checked
                  ? { backgroundColor: theme.primary, borderColor: theme.primary }
                  : { backgroundColor: theme.surface, borderColor: theme.edge },
              ]}
            >
              <Text kind="label" color={checked ? theme.onPrimary : theme.text}>
                {name.slice(0, 3)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </Labelled>
  );
}

const styles = StyleSheet.create({
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s },
  day: {
    minHeight: minimumTarget,
    minWidth: minimumTarget,
    borderWidth: 1,
    borderRadius: corner.m,
    paddingHorizontal: space.s,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
