/** What the App Store says about the newest version. Times are in milliseconds since 1970. */
export type StoreListing = {
  version: string;
  oldestSystem: string;
  released: number;
  page: string;
};
/** `tooOld` means this phone can never install the new version, so it must not be blocked. */
export type Decision = 'none' | 'needed' | 'tooOld';

const HOUR = 3_600_000;
/** A new version can be listed before every phone can download it. */
const WAIT = 24 * HOUR;
const BETWEEN_CHECKS = 6 * HOUR;

/** Above 0 if `a` is newer, 0 if the same, and NaN if either is not a plain version number. */
export function compareVersions(a: string, b: string): number {
  if (![a, b].every((version) => /^\d+(\.\d+)*$/.test(version))) return Number.NaN;
  const [x, y] = [a, b].map((version) => version.split('.').map(Number)) as [number[], number[]];
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const difference = (x[i] ?? 0) - (y[i] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

/** When in any doubt the answer is `none`, because being locked out is worse than being late. */
export function decide(
  listing: StoreListing | null,
  phone: { installed: string; system: string; now: number },
): Decision {
  if (!listing || !(compareVersions(listing.version, phone.installed) > 0)) return 'none';
  const system = compareVersions(phone.system, listing.oldestSystem);
  if (Number.isNaN(system)) return 'none';
  if (system < 0) return 'tooOld';
  return phone.now - listing.released >= WAIT ? 'needed' : 'none';
}

/** Reads the answer from Apple's lookup. Null if it is empty or odd. */
export function readListing(answer: unknown): StoreListing | null {
  const results = (answer as { results?: unknown } | null)?.results;
  const first: unknown = Array.isArray(results) ? results[0] : null;
  if (typeof first !== 'object' || first === null) return null;
  const found = first as Record<string, unknown>;
  const text = (key: string) => (typeof found[key] === 'string' ? found[key] : '');
  const released = Date.parse(text('currentVersionReleaseDate'));
  const [version, oldestSystem, page] = [
    text('version'),
    text('minimumOsVersion'),
    text('trackViewUrl'),
  ];
  if (!version || !oldestSystem || Number.isNaN(released)) return null;
  // Opened when the user taps, so it may only ever be a page in Apple's own shop.
  if (!page.startsWith('https://apps.apple.com/')) return null;
  return { version, oldestSystem, released, page };
}

export const isCheckDue = (last: number | null, now: number): boolean =>
  last === null || now < last || now - last >= BETWEEN_CHECKS;
