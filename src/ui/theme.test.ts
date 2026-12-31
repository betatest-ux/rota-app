import { palettes } from './theme';

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

describe.each(Object.entries(palettes))('%s colours meet WCAG AA for text', (_name, p) => {
  test.each([
    ['text on background', p.text, p.background],
    ['text on surface', p.text, p.surface],
    ['soft text on background', p.textSoft, p.background],
    ['soft text on surface', p.textSoft, p.surface],
    ['primary on surface', p.primary, p.surface],
    ['text on primary', p.onPrimary, p.primary],
    ['text on accent', p.onAccent, p.accent],
  ])('%s', (_pair, foreground, background) => {
    expect(contrast(foreground, background)).toBeGreaterThanOrEqual(4.5);
  });
});
