import { allRules, bankHolidaysOn, findRule, minimumWageOn, type RuleSet } from './index';

const nations = ['england', 'wales', 'scotland', 'northern_ireland'] as const;

test.each(Object.entries(allRules))(
  '%s: every set has a source, dates and no overlap',
  (_n, sets) => {
    for (const set of sets as RuleSet[]) {
      expect(set.sourceUrl).toMatch(/^https:\/\/www\.(gov|legislation\.gov)\.uk\//);
      expect(set.verifiedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(set.effectiveTo === null || set.effectiveFrom < set.effectiveTo).toBe(true);
    }
    for (const nation of nations) {
      const own = (sets as RuleSet[]).filter((s) => s.nations.includes(nation));
      expect(own.length).toBeGreaterThan(0);
      own.sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
      own.slice(1).forEach((set, i) => {
        const previousEnd = own[i]!.effectiveTo!;
        const dayAfter = new Date(Date.parse(previousEnd) + 86_400_000).toISOString().slice(0, 10);
        expect(set.effectiveFrom).toBe(dayAfter);
      });
    }
  },
);

test('the minimum wage changes on 1 April', () => {
  const adult = (date: string) => {
    const found = minimumWageOn('england', date);
    return found.known ? found.rule.rates.adult : found.reason;
  };
  expect(adult('2026-03-31')).toBe(122100);
  expect(adult('2026-04-01')).toBe(127100);
  expect(adult('2027-04-01')).toBe(132100);
});

test('dates outside the data are unknown, never guessed', () => {
  expect(minimumWageOn('wales', '2028-04-01')).toEqual({ known: false, reason: 'too_late' });
  expect(minimumWageOn('wales', '2020-01-01')).toEqual({ known: false, reason: 'too_early' });
  expect(findRule([], 'wales', '2026-01-01')).toEqual({ known: false, reason: 'too_early' });
});

test('bank holidays differ by nation', () => {
  const has = (nation: (typeof nations)[number], date: string) => {
    const found = bankHolidaysOn(nation, date);
    return found.known && found.rule.holidays.some((h) => h.date === date);
  };
  expect(has('scotland', '2029-11-30')).toBe(true);
  expect(has('england', '2029-11-30')).toBe(false);
});
