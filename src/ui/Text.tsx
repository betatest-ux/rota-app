import { createContext, type ReactNode, use } from 'react';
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

/**
 * How much larger the words in a bar may get, for somebody who uses very large text. Bars stay on
 * the screen, so at full size they would leave no room for the page. Words on the page have no limit.
 */
export const BarContext = createContext<number | undefined>(undefined);
export const BarText = ({ children }: { children: ReactNode }) => (
  <BarContext value={1.3}>{children}</BarContext>
);
/** For a sheet that a bar opens, which has the whole screen to itself. */
export const PageText = ({ children }: { children: ReactNode }) => (
  <BarContext value={undefined}>{children}</BarContext>
);

type Props = TextProps & { kind?: TextKind; soft?: boolean; color?: TextStyle['color'] };

export function Text({ kind = 'body', soft, color, style, ...rest }: Props) {
  const theme = useTheme();
  const limit = use(BarContext);
  const header = kind === 'title' || kind === 'heading';
  return (
    <NativeText
      accessibilityRole={header ? 'header' : undefined}
      maxFontSizeMultiplier={limit}
      {...rest}
      style={[kinds[kind], { color: color ?? (soft ? theme.textSoft : theme.text) }, style]}
    />
  );
}
