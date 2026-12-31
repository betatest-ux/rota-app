import { Temporal } from 'temporal-polyfill';

import { minimumWageOn, type MinimumWageRates, type Nation } from '@/rules';

export type WageBand = keyof MinimumWageRates['rates'];

/** The band on the first day of the pay period covers all of it. Null when the rules are unknown. */
export function wageBand(options: {
  nation: Nation;
  birthDate: string;
  periodStart: string;
  apprenticeSince?: string;
}): WageBand | null {
  const found = minimumWageOn(options.nation, options.periodStart);
  if (!found.known) return null;
  const { ages } = found.rule;
  const on = Temporal.PlainDate.from(options.periodStart);
  const yearsSince = (date: string) =>
    Temporal.PlainDate.from(date).until(on, { largestUnit: 'years' }).years;
  const age = yearsSince(options.birthDate);
  const { apprenticeSince } = options;
  if (apprenticeSince && apprenticeSince <= options.periodStart) {
    if (
      age < ages.apprenticeRateUnder ||
      yearsSince(apprenticeSince) < ages.apprenticeRateFirstYears
    )
      return 'apprentice';
  }
  if (age < ages.middleFrom) return 'under18';
  return age < ages.adultFrom ? 'age18to20' : 'adult';
}

export type MinimumWageCheck =
  | { checked: true; requiredRate: number; averageRate: number; shortfall: number }
  | { checked: false; reason: 'too_early' | 'too_late' | 'no_hours' };

/**
 * For hourly paid work only: salaried work follows different rules.
 * `countedPay` is `minimumWagePay` from `grossPay`, less any deductions that count.
 */
export function minimumWageCheck(options: {
  nation: Nation;
  periodStart: string;
  minutes: number;
  countedPay: number;
  band?: WageBand;
}): MinimumWageCheck {
  const { minutes, countedPay, band = 'adult' } = options;
  const found = minimumWageOn(options.nation, options.periodStart);
  if (!found.known) return { checked: false, reason: found.reason };
  if (minutes <= 0) return { checked: false, reason: 'no_hours' };
  const requiredRate = found.rule.rates[band];
  const short = (requiredRate * minutes) / 60 - countedPay;
  return {
    checked: true,
    requiredRate,
    averageRate: Math.round((countedPay * 60) / minutes),
    // To the nearest penny, so rounding on a payslip is not mistaken for underpayment.
    shortfall: Math.max(0, Math.round(short / 100) * 100),
  };
}
