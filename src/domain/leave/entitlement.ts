import { holidayRulesOn, type Nation } from '@/rules';

import { daysBetween, type Period } from '../time/periods';

type Unknown = { calculated: false; reason: 'too_early' | 'too_late' | 'no_rate_in_law' };

/** The legal minimum for regular hours: 5.6 weeks, up to 28 days. Contracts can give more. */
export function regularEntitlement(options: {
  weeklyMinutes: number;
  /** An average is fine: four on, four off is 3.5. */
  daysPerWeek: number;
  nation: Nation;
  leaveYear: Period;
  employmentStart?: string;
  employmentEnd?: string;
}): { calculated: true; minutes: number } | Unknown {
  const { weeklyMinutes, daysPerWeek, leaveYear, employmentStart, employmentEnd } = options;
  const found = holidayRulesOn(options.nation, leaveYear.start);
  if (!found.known) return { calculated: false, reason: found.reason };
  const { weeksTenths, maxDays } = found.rule;
  const fullYear = Math.min(
    (weeklyMinutes * weeksTenths) / 10,
    (weeklyMinutes * maxDays) / daysPerWeek,
  );
  const yearDays = daysBetween(leaveYear.start, leaveYear.end) + 1;
  const from =
    employmentStart && employmentStart > leaveYear.start ? employmentStart : leaveYear.start;
  const to = employmentEnd && employmentEnd < leaveYear.end ? employmentEnd : leaveYear.end;
  const daysLeft = Math.max(0, daysBetween(from, to) + 1);
  // Six decimal places first, so a stray fraction cannot add a minute.
  const exact = Number(((fullYear * daysLeft) / yearDays).toFixed(6));
  return { calculated: true, minutes: Math.ceil(exact) };
}

function irregularRate(nation: Nation, leaveYearStart: string): number | Unknown {
  const found = holidayRulesOn(nation, leaveYearStart);
  if (!found.known) return { calculated: false, reason: found.reason };
  return found.rule.irregularAccrualBasisPoints ?? { calculated: false, reason: 'no_rate_in_law' };
}

/**
 * Holiday built up in one pay period by someone with irregular hours or who works part of the year.
 * The law rounds to whole hours: under 30 minutes down, 30 minutes or more up.
 */
export function irregularAccrual(options: {
  workedMinutes: number;
  nation: Nation;
  leaveYearStart: string;
}): { calculated: true; minutes: number; exactMinutes: number } | Unknown {
  const rate = irregularRate(options.nation, options.leaveYearStart);
  if (typeof rate !== 'number') return rate;
  const scaled = options.workedMinutes * rate;
  return {
    calculated: true,
    minutes: Math.floor((scaled + 300_000) / 600_000) * 60,
    exactMinutes: scaled / 10_000,
  };
}

/** Holiday pay added to each payslip instead of paid when leave is taken. */
export function rolledUpHolidayPay(options: {
  pay: number;
  nation: Nation;
  leaveYearStart: string;
}): { calculated: true; amount: number } | Unknown {
  const rate = irregularRate(options.nation, options.leaveYearStart);
  if (typeof rate !== 'number') return rate;
  return { calculated: true, amount: Math.round((options.pay * rate) / 1_000_000) * 100 };
}

export type LeaveBalance = { total: number; taken: number; booked: number; remaining: number };

/** All in minutes. Leave from today onwards is booked; earlier leave is taken. */
export function leaveBalance(options: {
  entitlementMinutes: number;
  carriedOverMinutes?: number;
  bookings: { date: string; minutes: number }[];
  leaveYear: Period;
  today: string;
}): LeaveBalance {
  const { leaveYear, today } = options;
  const total = options.entitlementMinutes + (options.carriedOverMinutes ?? 0);
  let taken = 0;
  let booked = 0;
  for (const { date, minutes } of options.bookings) {
    if (date < leaveYear.start || date > leaveYear.end) continue;
    if (date < today) taken += minutes;
    else booked += minutes;
  }
  return { total, taken, booked, remaining: total - taken - booked };
}
