import { minimumWageCheck, wageBand } from './minimum-wage';

const check = (more: Partial<Parameters<typeof minimumWageCheck>[0]> = {}) =>
  minimumWageCheck({
    nation: 'england',
    periodStart: '2026-05-01',
    minutes: 600,
    countedPay: 1_271_000,
    ...more,
  });

test('exactly the minimum passes, a penny under does not', () => {
  expect(check()).toMatchObject({ shortfall: 0 });
  expect(check({ countedPay: 1_270_900 })).toMatchObject({ shortfall: 100 });
});
test('less than half a penny is rounding, not underpayment', () => {
  expect(check({ countedPay: 1_270_951 })).toMatchObject({ shortfall: 0 });
});
test('each age band has its own rate', () => {
  const rate = (band: 'adult' | 'age18to20' | 'under18' | 'apprentice') => check({ band });
  expect(rate('age18to20')).toMatchObject({ requiredRate: 108_500 });
  expect(rate('under18')).toMatchObject({ requiredRate: 80_000 });
  expect(rate('apprentice')).toMatchObject({ requiredRate: 80_000 });
});
test('no hours means nothing to check', () => {
  expect(check({ minutes: 0, countedPay: 0 })).toEqual({ checked: false, reason: 'no_hours' });
});
test('rates after the newest set are not guessed', () => {
  expect(check({ periodStart: '2028-04-01' })).toEqual({ checked: false, reason: 'too_late' });
  expect(check({ periodStart: '2023-04-01' })).toEqual({ checked: false, reason: 'too_early' });
});

test('age is taken on the first day of the pay period', () => {
  expect(wageBand({ nation: 'england', birthDate: '2005-05-02', periodStart: '2026-05-01' })).toBe(
    'age18to20',
  );
  expect(wageBand({ nation: 'england', birthDate: '2005-05-01', periodStart: '2026-05-01' })).toBe(
    'adult',
  );
  expect(wageBand({ nation: 'england', birthDate: '2008-05-02', periodStart: '2026-05-01' })).toBe(
    'under18',
  );
});
test('apprentices: under 19, or in the first year', () => {
  const band = (birthDate: string, apprenticeSince: string) =>
    wageBand({ nation: 'england', birthDate, apprenticeSince, periodStart: '2026-05-01' });
  expect(band('2007-05-02', '2024-01-01')).toBe('apprentice');
  expect(band('2000-01-01', '2025-05-02')).toBe('apprentice');
  expect(band('2000-01-01', '2025-05-01')).toBe('adult');
  expect(band('2000-01-01', '2026-06-01')).toBe('adult');
});

test('no band is guessed for dates without rules', () => {
  expect(
    wageBand({ nation: 'england', birthDate: '2000-01-01', periodStart: '2023-04-01' }),
  ).toBeNull();
});

test('an 18th birthday on the first day of the pay period counts', () => {
  const band = (birthDate: string) =>
    wageBand({ nation: 'england', birthDate, periodStart: '2026-05-01' });
  expect(band('2008-05-01')).toBe('age18to20');
});

test('apprentices at the exact limits', () => {
  const band = (birthDate: string, apprenticeSince: string) =>
    wageBand({ nation: 'england', birthDate, apprenticeSince, periodStart: '2026-05-01' });
  expect(band('2000-01-01', '2026-05-01')).toBe('apprentice');
  expect(band('2007-05-01', '2024-01-01')).toBe('age18to20');
});
