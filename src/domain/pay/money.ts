/** Money is a whole number of ten-thousandths of a pound, so £12.71 is 127100. */
export const POUND = 10_000;

/**
 * What somebody typed, such as `£1,234.50`. Null if it is not an amount of money.
 * Rates can have four decimal places, because some payslips show them that way.
 */
export function parsePounds(text: string, places: 2 | 4 = 2): number | null {
  const plain = text.replace(/[£,\s]/g, '');
  const found = /^(\d{1,7})(?:\.(\d{0,4}))?$/.exec(plain);
  if (!found || (found[2] ?? '').length > places) return null;
  return Number(found[1]) * POUND + Number((found[2] ?? '').padEnd(4, '0'));
}

/** For a box to type in: `12.71`, or `12.5525` when it needs all four. */
export function poundsToType(amount: number): string {
  const text = (amount / POUND).toFixed(4);
  return text.endsWith('00') ? text.slice(0, -2) : text;
}

/** `37.5` or `37:30` as minutes. Null if it cannot be a number of hours. */
export function parseHours(text: string, most: number): number | null {
  const plain = text.trim().replace(',', '.');
  const clock = /^(\d{1,4}):([0-5]\d)$/.exec(plain);
  const hours = clock ? Number(clock[1]) + Number(clock[2]) / 60 : Number(plain);
  if (plain === '' || !Number.isFinite(hours) || hours < 0 || hours > most) return null;
  return Math.round(hours * 60);
}
export const hoursToType = (minutes: number) => String(Number((minutes / 60).toFixed(2)));
