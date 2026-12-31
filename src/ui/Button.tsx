import { Pressable, StyleSheet, Text } from 'react-native';

import { minimumTarget, space, useTheme } from './theme';

type Props = { label: string; onPress: () => void; accessibilityLabel?: string };

export function Button({ label, onPress, accessibilityLabel }: Props) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: theme.primary, opacity: pressed ? 0.8 : 1 },
      ]}
    >
      <Text style={[styles.label, { color: theme.onPrimary }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: minimumTarget,
    borderRadius: 10,
    paddingHorizontal: space.m,
    paddingVertical: space.s,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontSize: 17, fontWeight: '600', textAlign: 'center' },
});
