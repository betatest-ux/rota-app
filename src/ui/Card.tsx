import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { corner, minimumTarget, space, useTheme } from './theme';

export function Card({ title, children }: { title?: string; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.line }]}>
      {title ? <Text kind="heading">{title}</Text> : null}
      {children}
    </View>
  );
}

export function Body({ children, soft }: { children: ReactNode; soft?: boolean }) {
  return <Text soft={soft}>{children}</Text>;
}

/** Something worth noticing. Never only a colour: it has an icon and says what it is. */
export function Notice({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return (
    <View
      accessibilityLiveRegion="polite"
      style={[styles.notice, { backgroundColor: theme.warning }]}
    >
      <Icon name="warning" size={22} color={theme.onWarning} />
      <Text color={theme.onWarning} style={styles.grow}>
        {children}
      </Text>
    </View>
  );
}

/** A line in a list that opens something. */
export function LinkRow(props: {
  label: string;
  detail?: string;
  icon?: IconName;
  mark?: ReactNode;
  /** Opens outside the app. */
  outside?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const { label, detail, icon, mark, outside, onPress } = props;
  return (
    <Pressable
      accessibilityRole={outside ? 'link' : 'button'}
      accessibilityLabel={detail ? `${label}, ${detail}` : label}
      onPress={onPress}
      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}
    >
      {mark ?? (icon ? <Icon name={icon} color={theme.primary} /> : null)}
      <View style={styles.grow}>
        <Text kind="strong">{label}</Text>
        {detail ? (
          <Text kind="small" soft>
            {detail}
          </Text>
        ) : null}
      </View>
      <Icon name={outside ? 'outside' : 'right'} size={20} color={theme.textSoft} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: corner.l, borderWidth: 1, padding: space.m, gap: space.s },
  notice: { borderRadius: corner.m, padding: space.m - 4, flexDirection: 'row', gap: space.s },
  row: {
    minHeight: minimumTarget,
    paddingVertical: space.xs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m,
  },
  grow: { flex: 1 },
});
