import { StyleSheet, Text as NativeText, type TextProps, type TextStyle } from 'react-native';

import { fonts, useTheme } from './theme';

const kinds = StyleSheet.create({
  title: { fontFamily: fonts.title, fontSize: 30, lineHeight: 38 },
  heading: { fontFamily: fonts.heading, fontSize: 20, lineHeight: 27 },
  time: { fontFamily: fonts.title, fontSize: 24, lineHeight: 31, fontVariant: ['tabular-nums'] },
  strong: { fontFamily: fonts.strong, fontSize: 16, lineHeight: 23 },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 24 },
  small: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
  label: { fontFamily: fonts.strong, fontSize: 14, lineHeight: 20 },
});
export type TextKind = keyof typeof kinds;

type Props = TextProps & { kind?: TextKind; soft?: boolean; color?: TextStyle['color'] };

export function Text({ kind = 'body', soft, color, style, ...rest }: Props) {
  const theme = useTheme();
  const header = kind === 'title' || kind === 'heading';
  return (
    <NativeText
      accessibilityRole={header ? 'header' : undefined}
      {...rest}
      style={[kinds[kind], { color: color ?? (soft ? theme.textSoft : theme.text) }, style]}
    />
  );
}
