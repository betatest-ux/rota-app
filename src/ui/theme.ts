import { useColorScheme } from 'react-native';

// SocialCareKit colours (PLAN.md section 2.1). Contrast is checked in theme.test.ts.
export const palettes = {
  light: {
    background: '#f6f9f9',
    surface: '#ffffff',
    text: '#1c2b2d',
    textSoft: '#47585a',
    line: '#d9e3e3',
    primary: '#0f5257',
    onPrimary: '#ffffff',
    accent: '#f4a259',
    onAccent: '#31200f',
  },
  dark: {
    background: '#061c1e',
    surface: '#0b2f32',
    text: '#eef5f5',
    textSoft: '#b4c6c7',
    line: '#24494c',
    primary: '#7fd0d4',
    onPrimary: '#062326',
    accent: '#f4a259',
    onAccent: '#31200f',
  },
} as const;

export const space = { s: 8, m: 16, l: 24 } as const;
export const minimumTarget = 48;

export function useTheme() {
  return palettes[useColorScheme() === 'dark' ? 'dark' : 'light'];
}
