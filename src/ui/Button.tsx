import { use } from 'react';
import { Pressable, StyleSheet, useWindowDimensions } from 'react-native';

import { Icon, type IconName } from './Icon';
import { BarContext, Text } from './Text';
import { corner, minimumTarget, space, useTheme, type Theme } from './theme';

type Kind = 'primary' | 'secondary' | 'quiet' | 'danger';
const colours = (theme: Theme, kind: Kind) =>
  ({
    primary: { back: theme.primary, ink: theme.onPrimary },
    secondary: { back: theme.tint, ink: theme.onTint },
    quiet: { back: 'transparent', ink: theme.primary },
    danger: { back: 'transparent', ink: theme.danger },
  })[kind];

type Props = {
  label: string;
  onPress: () => void;
  kind?: Kind;
  icon?: IconName;
  disabled?: boolean;
  /** Fills its share of a row. */
  grow?: boolean;
  accessibilityLabel?: string;
};

export function Button(props: Props) {
  const { label, onPress, kind = 'primary', icon, disabled = false, grow } = props;
  const { back, ink } = colours(useTheme(), kind);
  // With large text the words need all the room a bar has.
  const inBar = use(BarContext) !== undefined;
  const wordsOnly = useWindowDimensions().fontScale > 1.3 && inBar;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        grow && styles.grow,
        { backgroundColor: back, opacity: disabled ? 0.45 : pressed ? 0.75 : 1 },
      ]}
    >
      {icon && !wordsOnly ? <Icon name={icon} size={22} color={ink} /> : null}
      <Text kind="strong" color={ink} style={styles.label}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Only an icon to look at, so the label is for screen readers and is not optional. */
export function IconButton(props: {
  icon: IconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const theme = useTheme();
  const { icon, label, onPress, disabled = false } = props;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.iconButton, { opacity: disabled ? 0.35 : pressed ? 0.6 : 1 }]}
    >
      <Icon name={icon} size={26} color={theme.primary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: minimumTarget,
    borderRadius: corner.m,
    paddingHorizontal: space.m,
    paddingVertical: space.s,
    flexDirection: 'row',
    gap: space.s,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grow: { flexGrow: 1 },
  label: { textAlign: 'center', flexShrink: 1 },
  iconButton: {
    width: minimumTarget,
    height: minimumTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
