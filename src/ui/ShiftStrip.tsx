import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import type { Row } from '@/db/store';

import { Icon } from './Icon';
import { ShiftMark, lookOf } from './ShiftMark';
import { Text } from './Text';
import { corner, minimumTarget, space, useTheme } from './theme';

/** One line of shift types to pick from, and a last choice for no shift at all. */
export function ShiftStrip(props: {
  label: string;
  types: Row<'shift_type'>[];
  value: string | null;
  onChange: (type: Row<'shift_type'> | null) => void;
  none: string;
}) {
  const theme = useTheme();
  const { label, types, value, onChange, none } = props;
  const option = (
    { id, name }: { id: string | null; name: string },
    mark: ReactNode,
    choose: () => void,
  ) => {
    const checked = id === value;
    return (
      <Pressable
        key={id ?? 'none'}
        accessibilityRole="radio"
        accessibilityState={{ checked }}
        accessibilityLabel={name}
        onPress={choose}
        style={[
          styles.option,
          {
            borderColor: checked ? theme.primary : 'transparent',
            backgroundColor: checked ? theme.tint : 'transparent',
          },
        ]}
      >
        {mark}
        <Text kind="small" numberOfLines={2} style={styles.name}>
          {name}
        </Text>
      </Pressable>
    );
  };
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      contentContainerStyle={styles.options}
    >
      {types.map((type) =>
        option(type, <ShiftMark look={lookOf(type, undefined)} status={type.status} />, () =>
          onChange(type),
        ),
      )}
      {option(
        { id: null, name: none },
        <View style={styles.rubber}>
          <Icon name="rubber" color={theme.text} />
        </View>,
        () => onChange(null),
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  options: { gap: space.xs },
  option: {
    width: 96,
    minHeight: minimumTarget + 32,
    borderWidth: 2,
    borderRadius: corner.m,
    padding: space.xs,
    alignItems: 'center',
    gap: 2,
  },
  name: { textAlign: 'center', lineHeight: 17 },
  rubber: { height: 40, justifyContent: 'center' },
});
