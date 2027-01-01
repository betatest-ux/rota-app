import type { NewRow, Row, Store } from '@/db/store';
import { dateOf, dayNumber } from '@/domain/calendar/grid';
import { type Extra, type GrossPay, type PayTerms, grossPay, rateOn } from '@/domain/pay/gross';
import { type MinimumWageCheck, type WageBand, minimumWageCheck } from '@/domain/pay/minimum-wage';
import { countSegment } from '@/domain/hours/count';
import { rolledUpHolidayPay } from '@/domain/leave/entitlement';
import { type Suspect, explainDifference } from '@/domain/payslip/explain';
import { type Duty, resolveDuty } from '@/domain/shifts/duty';
import { paydayFor } from '@/domain/time/paydays';
import { type Period, periodContaining } from '@/domain/time/periods';
import { type Shift, holidayOn, isOn } from '@/services/calendar/days';
import { actualDuty } from '@/services/hours/hours';
import { leaveYearOn } from '@/services/leave/leave';

export type PayRule = Row<'pay_rule'>;
type Job = Row<'job'>;

const extraOf = ({ amount, basisPoints }: PayRule): Extra =>
  basisPoints === null ? { type: 'amount', amount: amount ?? 0 } : { type: 'percent', basisPoints };
const some = <T>(list: T[]) => (list.length === 0 ? undefined : list);

/** The rules the user typed in, as the pay engine wants them. */
export function termsOf(job: Pick<Job, 'payOptions'>, rules: PayRule[]): PayTerms {
  const of = (kind: PayRule['kind']) => rules.filter((rule) => rule.kind === kind);
  const dated = ({ id, effectiveFrom, effectiveTo }: PayRule) => ({
    ...{ id, startsOn: effectiveFrom, endsOn: effectiveTo ?? undefined },
  });
  const { hourly, suitableSleepingFacilities, combine, clockChangePay } = job.payOptions;
  return {
    ...{ hourly, suitableSleepingFacilities, combine, clockChangePay },
    baseRates: of('base').flatMap(({ amount, effectiveFrom, segmentKinds }) =>
      (segmentKinds.length === 0 ? [undefined] : segmentKinds).map((kind) => ({
        ...{ amount: amount ?? 0, effectiveFrom, kind },
      })),
    ),
    enhancements: of('enhancement').map((rule) => ({
      ...{ ...dated(rule), extra: extraOf(rule) },
      ...{ days: some(rule.days), kinds: some(rule.segmentKinds) },
      ...{ from: rule.fromTime ?? undefined, to: rule.toTime ?? undefined },
      ...{ bankHolidays: rule.bankHolidays, wholeShift: rule.wholeShift },
    })),
    overtime: of('overtime').map((rule) => ({
      ...{ ...dated(rule), extra: extraOf(rule), per: rule.overtimePer ?? 'week' },
      afterMinutes: rule.overtimeAfterMinutes ?? 0,
    })),
    flatPayments: of('flat').flatMap((rule) =>
      (rule.segmentKinds.length === 0 ? (['shift'] as const) : rule.segmentKinds).map((per) => ({
        ...{ ...dated(rule), per, amount: rule.amount ?? 0 },
      })),
    ),
  };
}

const bankHolidaysIn = (job: Job, { start, end }: Period) =>
  new Set(
    // A night shift on the last day can end on a bank holiday.
    Array.from({ length: dayNumber(end) - dayNumber(start) + 4 }, (_, i) =>
      dateOf(dayNumber(start) + i),
    ).filter((date) => holidayOn([job.nation], date) !== null),
  );

/** Whether a shift has paid hours but no hourly rate for its date. */
const needsRate = (terms: PayTerms, shift: Shift) =>
  [shift.segments, shift.actualSegments ?? []].some((segments) =>
    segments.length === 0
      ? false
      : resolveDuty({ ...actualDuty(shift), segments }).segments.some(
          (segment) =>
            countSegment(segment, terms).paidMinutes > 0 &&
            rateOn(terms.baseRates, shift.date, segment.kind) === null,
        ),
  );

export type PayEstimate = {
  /** For every shift in the period, worked or still to come. */
  pay: GrossPay;
  /** The part of it for shifts that have finished. */
  earned: number;
  /** Leave at the basic rate. */
  leave: { minutes: number; amount: number };
  /** Holiday pay added to every payslip, for irregular hours. */
  rolledUp: number;
  sickMinutes: number;
  total: number;
  minimumWage: MinimumWageCheck;
  band: WageBand;
};
/** What to put right before there can be an estimate. */
export type NoEstimate = { missingRateOn: string };

export const readBand = (store: Store) => store.setting<WageBand>('wageBand', 'adult');

/** An estimate for one job and pay period. */
export function readPay(
  store: Store,
  options: { job: Job; period: Period; now: number },
): PayEstimate | NoEstimate {
  const { job, period, now } = options;
  const terms = termsOf(job, store.payRules(job.id));
  // Weekly and monthly overtime can start counting before the pay period does.
  const first = dateOf(dayNumber(period.start) - 31);
  const shifts = store.shiftsBetween(first, period.end).filter(({ jobId }) => jobId === job.id);
  const inPeriod = ({ date }: Shift) => date >= period.start;
  const working = shifts.filter(({ status }) => isOn(status));
  const { holidayPay = 'taken' } = job.payOptions;
  const leavePaid = holidayPay === 'taken';
  // Leave on the calendar without a booking is annual leave.
  const kindOf = ({ leaveBookingId }: Shift) =>
    (leaveBookingId && store.get('leave_booking', leaveBookingId)?.kind) || 'annual';
  const onLeave = shifts.filter(
    (shift) =>
      shift.status === 'leave' &&
      inPeriod(shift) &&
      (kindOf(shift) === 'annual' || kindOf(shift) === 'other'),
  );

  const unpaid = [...working.filter(inPeriod), ...(leavePaid ? onLeave : [])].find((shift) =>
    needsRate(terms, shift),
  );
  if (unpaid) return { missingRateOn: unpaid.date };

  const bankHolidays = bankHolidaysIn(job, { start: first, end: period.end });
  const gross = (list: Shift[], own: PayTerms = terms) =>
    grossPay({ duties: list.map(actualDuty), period, terms: own, bankHolidays });
  const pay = gross(working);
  const finished = (shift: Shift) =>
    shift.status === 'worked' || resolveDuty(actualDuty(shift)).end <= now;
  const { hourly, baseRates } = terms;
  const leave = leavePaid
    ? gross(
        onLeave.map((shift) => ({ ...shift, actualSegments: null })),
        { hourly, baseRates },
      )
    : null;
  const sick = shifts.filter((shift) => shift.status === 'sick' && inPeriod(shift));
  const minutesOf = (duties: Duty[]) =>
    duties
      .flatMap((duty) => resolveDuty(duty).segments)
      .reduce((total, segment) => total + countSegment(segment, terms).paidMinutes, 0);
  const leaveYear = leaveYearOn(job, period.start)?.start ?? period.start;
  const share =
    holidayPay === 'rolled_up'
      ? rolledUpHolidayPay({ pay: pay.total, nation: job.nation, leaveYearStart: leaveYear })
      : null;
  const rolledUp = share?.calculated ? share.amount : 0;
  const band = readBand(store);
  return {
    pay,
    earned: gross(working.filter(finished)).total,
    leave: { minutes: leave?.paidMinutes ?? 0, amount: leave?.total ?? 0 },
    sickMinutes: minutesOf(sick.map(actualDuty)),
    rolledUp,
    total: pay.total + (leave?.total ?? 0) + rolledUp,
    minimumWage: minimumWageCheck({
      ...{ nation: job.nation, periodStart: period.start, band },
      ...{ minutes: pay.minimumWageMinutes, countedPay: pay.minimumWagePay },
    }),
    band,
  };
}

/** What might explain a payslip that differs from the estimate. Empty if nothing does by itself. */
export function explainPayslip(
  store: Store,
  options: { job: Job; period: Period; difference: { gross: number; minutes: number | null } },
): Suspect[] {
  const { job, period, difference } = options;
  const terms = termsOf(job, store.payRules(job.id));
  const first = dateOf(dayNumber(period.start) - 31);
  const all = store.shiftsBetween(first, period.end).filter(({ jobId }) => jobId === job.id);
  const working = all.filter(({ status }) => isOn(status));
  const bankHolidays = bankHolidaysIn(job, { start: first, end: period.end });
  const payFor = (duties: Duty[], when: Period = period) => {
    const { total, paidMinutes } = grossPay({ duties, period: when, terms, bankHolidays });
    return { total, paidMinutes };
  };
  const duties = working.map(actualDuty);
  const estimate = grossPay({ duties, period, terms, bankHolidays });
  const change = (
    reason: Suspect['reason'],
    id: string,
    to: { total: number; paidMinutes: number },
    from: { total: number; paidMinutes: number } = estimate,
  ): Suspect => ({
    ...{ reason, id },
    ...{ gross: to.total - from.total, minutes: to.paidMinutes - from.paidMinutes },
  });
  const without = (shift: Shift) => duties.filter(({ id }) => id !== shift.id);
  const asPlanned = (shift: Shift): Duty => ({
    ...{ id: shift.id, jobId: shift.jobId, date: shift.date, segments: shift.segments },
  });
  const suspects = all.flatMap((shift): Suspect[] => {
    const on = isOn(shift.status);
    // Without a rate for that day there is no telling what it was worth.
    if (needsRate(terms, shift)) return [];
    if (shift.date >= period.start) {
      if (on)
        return [
          change('shift_missing', shift.id, payFor(without(shift))),
          ...(shift.actualSegments
            ? [change('change_missing', shift.id, payFor([...without(shift), asPlanned(shift)]))]
            : []),
        ];
      const extra = shift.status === 'cancelled' || shift.status === 'swapped';
      return extra ? [change('shift_extra', shift.id, payFor([...duties, actualDuty(shift)]))] : [];
    }
    if (!on) return [];
    const day = { start: shift.date, end: shift.date };
    const then = payFor(duties, day);
    const late = shift.actualSegments
      ? [
          change(
            ...(['change_from_before', shift.id, then] as const),
            payFor([...without(shift), asPlanned(shift)], day),
          ),
        ]
      : [];
    return [change('shift_from_before', shift.id, then, payFor(without(shift), day)), ...late];
  });
  for (const line of estimate.lines) {
    if (line.kind === 'basic') continue;
    suspects.push({ reason: 'payment_missing', id: line.id, gross: -line.amount, minutes: 0 });
    if (line.kind === 'flat' && line.count > 1)
      suspects.push({ reason: 'one_payment_missing', id: line.id, gross: -line.rate, minutes: 0 });
  }
  return explainDifference(suspects, difference);
}

/** When a pay period is paid, if the user has said. */
export function paydayOf(job: Pick<Job, 'payOptions'>, period: Period): string | null {
  const { payday, period: rule } = job.payOptions;
  return payday && rule ? paydayFor(payday, period, rule.every === 'month') : null;
}
export const payPeriodOn = (job: Pick<Job, 'payOptions'>, date: string): Period | null =>
  job.payOptions.period ? periodContaining(job.payOptions.period, date) : null;

/** The same on every phone, so that merging two copies never makes two of one payslip. */
export const payslipId = (jobId: string, period: Period) => `${jobId}:${period.start}`;
export const readPayslip = (store: Store, jobId: string, period: Period) =>
  store.get('payslip', payslipId(jobId, period));
/** Ones for pay periods that start in this time, in case the pay periods were changed since. */
export const payslipsIn = (store: Store, jobId: string, { start, end }: Period) =>
  store
    .payPeriods(jobId)
    .filter(({ startDate }) => startDate >= start && startDate <= end)
    .flatMap((period) => {
      const payslip = store.get('payslip', period.id);
      return payslip ? [{ payslip, period: { start: period.startDate, end: period.endDate } }] : [];
    });

export function savePayslip(
  store: Store,
  job: Job,
  period: Period,
  payslip: Omit<NewRow<'payslip'>, 'id' | 'payPeriodId'>,
) {
  const id = payslipId(job.id, period);
  store.change('payslip', () => {
    store.save('pay_period', {
      ...{ id, jobId: job.id, startDate: period.start, endDate: period.end },
      payDate: paydayOf(job, period),
    });
    store.save('payslip', { ...payslip, id, payPeriodId: id });
  });
}
export const removePayslip = (store: Store, jobId: string, period: Period) =>
  store.change('payslip', () => store.remove('pay_period', payslipId(jobId, period)));

/**
 * Saves a rule. One that replaces another ends the old one the day before, so pay before then
 * stays as it was.
 */
export function savePayRule(store: Store, rule: NewRow<'pay_rule'>, replaces?: PayRule) {
  store.change('pay', () => {
    if (replaces && replaces.kind !== 'base') {
      const endsOn = dateOf(dayNumber(rule.effectiveFrom) - 1);
      // One that starts no later than the old one takes its place altogether.
      if (endsOn < replaces.effectiveFrom) store.remove('pay_rule', replaces.id);
      else store.save('pay_rule', { ...replaces, effectiveTo: endsOn });
    }
    store.save('pay_rule', rule);
  });
}
