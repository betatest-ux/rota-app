/* Colours are `#rrggbb`. People can choose any, so the writing on top has to adapt. */

const channels = (hex: string) =>
  [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255) as [number, number, number];

/** How bright a colour looks, from 0 to 1, as WCAG defines it. */
export function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((value) =>
    value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4,
  ) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: string, b: string): number {
  const [one, two] = [luminance(a), luminance(b)];
  return (Math.max(one, two) + 0.05) / (Math.min(one, two) + 0.05);
}

const DARK = '#000000';
const LIGHT = '#ffffff';
/** Black or white, whichever is easier to read on this colour. One always reaches 4.5 to 1. */
export const inkOn = (hex: string) =>
  contrast(LIGHT, hex) >= 4.5 || contrast(LIGHT, hex) >= contrast(DARK, hex) ? LIGHT : DARK;

export const isColour = (text: string) => /^#[0-9a-f]{6}$/i.test(text);

/** Hue 0 to 360, the others 0 to 1. */
export type Hsv = { hue: number; strength: number; brightness: number };
export function fromHsv({ hue, strength, brightness }: Hsv): string {
  const part = (offset: number) => {
    const k = (offset + hue / 60) % 6;
    const value = brightness - brightness * strength * Math.max(0, Math.min(k, 4 - k, 1));
    return Math.round(value * 255)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${part(5)}${part(3)}${part(1)}`;
}
export function toHsv(hex: string): Hsv {
  const [r, g, b] = channels(hex);
  const brightness = Math.max(r, g, b);
  const range = brightness - Math.min(r, g, b);
  let hue = 0;
  if (range > 0) {
    if (brightness === r) hue = ((g - b) / range + 6) % 6;
    else if (brightness === g) hue = (b - r) / range + 2;
    else hue = (r - g) / range + 4;
  }
  return { hue: hue * 60, strength: brightness === 0 ? 0 : range / brightness, brightness };
}
