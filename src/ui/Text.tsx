import { createContext, type ReactNode, use } from 'react';
import {
  PixelRatio,
  Platform,
  StyleSheet,
  Text as NativeText,
  type TextProps,
  type TextStyle,
} from 'react-native';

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
const styles = StyleSheet.create({ ownHeight: { lineHeight: undefined } });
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
  const inBar = use(BarContext);
  const limit = rest.maxFontSizeMultiplier ?? inBar;
  const header = kind === 'title' || kind === 'heading';
  // On Android a size limit does not reach the line height, which would push the words out of place.
  // Nor do the lines of big words grow as much as the letters, which would cut off the tail of a y.
  const ownHeight =
    Platform.OS === 'android' &&
    PixelRatio.getFontScale() > (limit ?? (header || kind === 'time' ? 1.3 : Infinity));
  return (
    <NativeText
      accessibilityRole={header ? 'header' : undefined}
      {...rest}
      maxFontSizeMultiplier={limit}
      style={[
        kinds[kind],
        { color: color ?? (soft ? theme.textSoft : theme.text) },
        style,
        ownHeight && styles.ownHeight,
      ]}
    />
  );
}
