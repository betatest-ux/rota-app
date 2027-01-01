import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { space, useTheme } from './theme';

export function Card({ title, children }: { title?: string; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.line }]}>
      {title ? (
        <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>
          {title}
        </Text>
      ) : null}
      {children}
    </View>
  );
}

export function Body({ children, soft }: { children: ReactNode; soft?: boolean }) {
  const theme = useTheme();
  return (
    <Text style={[styles.body, { color: soft ? theme.textSoft : theme.text }]}>{children}</Text>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 14, borderWidth: 1, padding: space.m, gap: space.s },
  title: { fontSize: 19, fontWeight: '700' },
  body: { fontSize: 16, lineHeight: 24 },
});
