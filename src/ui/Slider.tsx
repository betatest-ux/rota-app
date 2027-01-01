import { useState } from 'react';
import { type GestureResponderEvent, StyleSheet, View } from 'react-native';

import { Text } from './Text';
import { minimumTarget, space, useTheme } from './theme';

/** A bar to slide along. `track` is the colours to show behind it, from one end to the other. */
export function Slider(props: {
  label: string;
  /** From 0 to 1. */
  value: number;
  track: string[];
  onChange: (value: number) => void;
}) {
  const theme = useTheme();
  const [width, setWidth] = useState(1);
  const { label, value, track, onChange } = props;
  const set = (next: number) => onChange(Math.max(0, Math.min(1, next)));
  const touch = (event: GestureResponderEvent) => set(event.nativeEvent.locationX / width);
  return (
    <View style={styles.field}>
      <Text kind="label">{label}</Text>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={({ nativeEvent }) =>
          set(value + (nativeEvent.actionName === 'increment' ? 0.05 : -0.05))
        }
        onLayout={(event) => setWidth(Math.max(1, event.nativeEvent.layout.width))}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={touch}
        onResponderMove={touch}
        style={styles.touch}
      >
        {/* Touches must land on the bar itself, or the position would be measured from the part. */}
        <View pointerEvents="none" style={[styles.track, { borderColor: theme.edge }]}>
          {track.map((colour, i) => (
            <View key={i} style={[styles.grow, { backgroundColor: colour }]} />
          ))}
        </View>
        <View
          pointerEvents="none"
          style={[
            styles.thumb,
            { left: value * (width - 28), borderColor: theme.text, backgroundColor: theme.surface },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: space.xs },
  touch: { height: minimumTarget, justifyContent: 'center' },
  track: {
    height: 20,
    borderRadius: 10,
    borderWidth: 1,
    overflow: 'hidden',
    flexDirection: 'row',
  },
  grow: { flex: 1 },
  thumb: { position: 'absolute', width: 28, height: 28, borderRadius: 14, borderWidth: 3 },
});
