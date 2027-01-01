import { useColorScheme } from 'react-native';

// SocialCareKit colours (PLAN.md section 2.1). Contrast is checked in theme.test.ts.
export const palettes = {
  light: {
    background: '#f6f9f9',
    surface: '#ffffff',
    text: '#1c2b2d',
    textSoft: '#47585a',
    line: '#d9e3e3',
    /** Edges of things people tap or type in. */
    edge: '#6f8486',
    primary: '#0f5257',
    onPrimary: '#ffffff',
    tint: '#dcecec',
    onTint: '#0b4145',
    accent: '#f4a259',
    onAccent: '#31200f',
    danger: '#a3291f',
    onDanger: '#ffffff',
    warning: '#fff1de',
    onWarning: '#5a3410',
  },
  dark: {
    background: '#061c1e',
    surface: '#0b2f32',
    text: '#eef5f5',
    textSoft: '#b4c6c7',
    line: '#24494c',
    edge: '#7d999b',
    primary: '#7fd0d4',
    onPrimary: '#062326',
    tint: '#14464a',
    onTint: '#d5f0f1',
    accent: '#f4a259',
    onAccent: '#31200f',
    danger: '#ffb4a9',
    onDanger: '#4a0d07',
    warning: '#4a3014',
    onWarning: '#ffe2c0',
  },
} as const;
export type Theme = (typeof palettes)['light' | 'dark'];

export const space = { xs: 4, s: 8, m: 16, l: 24 } as const;
export const minimumTarget = 48;
export const corner = { s: 8, m: 12, l: 16 } as const;

/** Bundled by the expo-font plugin in app.json. Each weight is its own font. */
export const fonts = {
  body: 'Inter-Regular',
  strong: 'Inter-SemiBold',
  heading: 'PlusJakartaSans-Bold',
  title: 'PlusJakartaSans-ExtraBold',
  icons: 'CalendarIcons',
} as const;

export function useTheme(): Theme {
  return palettes[useColorScheme() === 'dark' ? 'dark' : 'light'];
}
