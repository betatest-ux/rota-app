import bankHolidayData from './data/bank-holidays.json';
import holidayData from './data/holiday.json';
import minimumWageData from './data/minimum-wage.json';
import workingTimeData from './data/working-time.json';

export type Nation = 'england' | 'wales' | 'scotland' | 'northern_ireland';

/** Every rule set says when it applies, where it came from and when it was last checked. */
export type RuleSet = {
  nations: Nation[];
  effectiveFrom: string;
  /** Null when there is no known end date. */
  effectiveTo: string | null;
  sourceUrl: string;
  verifiedOn: string;
};

/** Money is in ten-thousandths of a pound, so 127100 is £12.71. */
export type MinimumWageRates = RuleSet & {
  rates: { adult: number; age18to20: number; under18: number; apprentice: number };
  /** Regulations 4A and 5 of the 2015 Regulations. */
  ages: {
    adultFrom: number;
    middleFrom: number;
    apprenticeRateUnder: number;
    apprenticeRateFirstYears: number;
  };
};
export type AdultLimits = {
  weeklyMinutes: number;
  averagingWeeks: number;
  averagingWeeksRoundTheClockCare: number;
  maxAgreedAveragingWeeks: number;
  dailyRestMinutes: number;
  weeklyRestMinutes: number;
  fortnightlyRestMinutes: number;
  breakAfterMinutes: number;
  breakMinutes: number;
  nightStart: string;
  nightEnd: string;
  nightWorkerMinutes: number;
  nightAverageMinutes: number;
  /** To cancel an opt-out: at least these days, and up to these months if the agreement says so. */
  optOutNoticeDays: number;
  optOutNoticeMostMonths: number;
};
export type YoungLimits = {
  dailyMinutes: number;
  weeklyMinutes: number;
  dailyRestMinutes: number;
  weeklyRestMinutes: number;
  breakAfterMinutes: number;
  breakMinutes: number;
  nightStart: string;
  nightEnd: string;
};
export type WorkingTimeRules = RuleSet & { adult: AdultLimits; young: YoungLimits };
export type HolidayRules = RuleSet & {
  /** 56 means 5.6 weeks. */
  weeksTenths: number;
  maxDays: number;
  /** 1207 means 12.07%. Null where the law sets no such rate. */
  irregularAccrualBasisPoints: number | null;
};
export type BankHolidays = RuleSet & { holidays: { date: string; title: string }[] };

/** An unknown date is an answer in its own right: the app says so and never guesses. */
export type Lookup<T> =
  { known: true; rule: T } | { known: false; reason: 'too_early' | 'too_late' };

export function findRule<T extends RuleSet>(sets: T[], nation: Nation, date: string): Lookup<T> {
  const own = sets.filter((set) => set.nations.includes(nation));
  const rule = own.find(
    (set) => set.effectiveFrom <= date && (set.effectiveTo === null || date <= set.effectiveTo),
  );
  if (rule) return { known: true, rule };
  return {
    known: false,
    reason: own.some((set) => set.effectiveFrom <= date) ? 'too_late' : 'too_early',
  };
}

export const allRules = {
  minimumWage: minimumWageData as MinimumWageRates[],
  workingTime: workingTimeData as WorkingTimeRules[],
  holiday: holidayData as HolidayRules[],
  bankHolidays: bankHolidayData as BankHolidays[],
};

export const minimumWageOn = (nation: Nation, date: string) =>
  findRule(allRules.minimumWage, nation, date);
export const workingTimeOn = (nation: Nation, date: string) =>
  findRule(allRules.workingTime, nation, date);
export const holidayRulesOn = (nation: Nation, date: string) =>
  findRule(allRules.holiday, nation, date);
export const bankHolidaysOn = (nation: Nation, date: string) =>
  findRule(allRules.bankHolidays, nation, date);
