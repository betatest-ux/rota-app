import { contrast } from '@/domain/calendar/colour';

import { palettes } from './theme';

describe.each(Object.entries(palettes))('%s colours meet WCAG AA for text', (_name, p) => {
  test.each([
    ['text on background', p.text, p.background],
    ['text on surface', p.text, p.surface],
    ['soft text on background', p.textSoft, p.background],
    ['soft text on surface', p.textSoft, p.surface],
    ['primary on surface', p.primary, p.surface],
    ['text on primary', p.onPrimary, p.primary],
    ['text on accent', p.onAccent, p.accent],
    ['primary on background', p.primary, p.background],
    ['text on a tint', p.onTint, p.tint],
    ['danger on background', p.danger, p.background],
    ['danger on surface', p.danger, p.surface],
    ['text on danger', p.onDanger, p.danger],
    ['text on a warning', p.onWarning, p.warning],
  ])('%s', (_pair, foreground, background) => {
    expect(contrast(foreground, background)).toBeGreaterThanOrEqual(4.5);
  });
  // WCAG asks 3 to 1 of anything needed to see where a button or a box is.
  test.each([
    ['edge on background', p.edge, p.background],
    ['edge on surface', p.edge, p.surface],
    ['chosen day', p.primary, p.tint],
  ])('%s', (_pair, line, background) => {
    expect(contrast(line, background)).toBeGreaterThanOrEqual(3);
  });
});
