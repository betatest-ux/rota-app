import { type StoreListing, compareVersions, decide, isCheckDue, readListing } from './updates';

const HOUR = 3_600_000;
const released = Date.parse('2027-03-01T09:00:00Z');
const listing: StoreListing = {
  ...{ version: '1.10', oldestSystem: '16.4', released },
  page: 'https://apps.apple.com/gb/app/my-shift-work-calendar/id1',
};
const phone = { installed: '1.9', system: '26.2', now: released + 24 * HOUR };

test('compares version numbers as numbers', () => {
  expect(compareVersions('1.10', '1.9')).toBeGreaterThan(0);
  expect(compareVersions('1.9', '1.10')).toBeLessThan(0);
  expect(compareVersions('1.0', '1.0.0')).toBe(0);
  expect(compareVersions('1.0.1', '1')).toBeGreaterThan(0);
  expect(compareVersions('2', '1.99.99')).toBeGreaterThan(0);
  // Nothing sensible can be said about these, so they never make an update needed.
  for (const odd of ['', 'v2', '1..2', '2.0-beta', '1,2']) {
    expect(compareVersions(odd, '1.0')).toBeNaN();
    expect(compareVersions('1.0', odd)).toBeNaN();
  }
});

test('an update is needed, however many versions were skipped', () => {
  expect(decide(listing, phone)).toBe('needed');
  expect(decide(listing, { ...phone, installed: '0.3' })).toBe('needed');
});

test('there is nothing to do when the app is up to date or ahead of the store', () => {
  expect(decide(listing, { ...phone, installed: '1.10' })).toBe('none');
  expect(decide(listing, { ...phone, installed: '1.11' })).toBe('none');
  expect(decide(null, phone)).toBe('none');
  expect(decide({ ...listing, version: 'new' }, phone)).toBe('none');
});

test('waits a day after a release', () => {
  expect(decide(listing, { ...phone, now: phone.now - 1 })).toBe('none');
  // A phone with the wrong date is not locked out either.
  expect(decide(listing, { ...phone, now: released - 400 * 24 * HOUR })).toBe('none');
});

test('a phone too old for the new version is never blocked', () => {
  expect(decide({ ...listing, oldestSystem: '27.0' }, phone)).toBe('tooOld');
  expect(decide({ ...listing, oldestSystem: '26.2' }, phone)).toBe('needed');
  // If either number makes no sense, nobody is blocked.
  expect(decide({ ...listing, oldestSystem: '?' }, phone)).toBe('none');
  expect(decide(listing, { ...phone, system: '' })).toBe('none');
});

test('reads Apple’s answer, and treats anything odd as no answer', () => {
  const result = {
    version: '1.10',
    minimumOsVersion: '16.4',
    currentVersionReleaseDate: '2027-03-01T09:00:00Z',
    trackViewUrl: listing.page,
  };
  const answer = (change: object) => ({ resultCount: 1, results: [{ ...result, ...change }] });
  expect(readListing(answer({}))).toEqual(listing);
  for (const odd of [
    ...[null, 'html', 7, [], {}, { results: [] }, { results: [null] }, { results: 'x' }],
    ...[answer({ version: 1.1 }), answer({ minimumOsVersion: undefined })],
    ...[answer({ currentVersionReleaseDate: 'soon' }), answer({ trackViewUrl: undefined })],
    ...[answer({ trackViewUrl: 'https://example.com/app' })],
    ...[answer({ trackViewUrl: 'https://apps.apple.com.example.com/app' })],
  ])
    expect(readListing(odd)).toBeNull();
});

test('checks when opened, and after six hours', () => {
  expect(isCheckDue(null, 5)).toBe(true);
  expect(isCheckDue(1000, 1000 + 6 * HOUR - 1)).toBe(false);
  expect(isCheckDue(1000, 1000 + 6 * HOUR)).toBe(true);
  // The phone's clock was put back.
  expect(isCheckDue(1000, 999)).toBe(true);
});
