import { Text } from 'react-native';

import glyphs from './icon-glyphs.json';
import { fonts } from './theme';

export type ShiftIcon = keyof typeof glyphs.shift;
export type ButtonIcon = keyof typeof glyphs.buttons;
export type IconName = ShiftIcon | ButtonIcon;
const all: Record<string, number | undefined> = { ...glyphs.shift, ...glyphs.buttons };
export const shiftIcons = Object.keys(glyphs.shift) as ShiftIcon[];

/** Decoration only. Whatever it sits in says what it means. */
export function Icon({ name, size = 24, color }: { name: string; size?: number; color: string }) {
  const code = all[name];
  // A rota from a newer version may use an icon this one does not have.
  if (code === undefined) return null;
  return (
    <Text
      accessible={false}
      importantForAccessibility="no"
      aria-hidden
      allowFontScaling={false}
      style={{ fontFamily: fonts.icons, fontSize: size, lineHeight: size, color }}
    >
      {String.fromCodePoint(code)}
    </Text>
  );
}
