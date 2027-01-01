import type { TimeOff } from '@/db/schema';
import type { NewRow, Row, Store } from '@/db/store';
import { dateOf, dayNumber } from '@/domain/calendar/grid';
import { countHours } from '@/domain/hours/count';
import {
  type LeaveBalance,
  irregularAccrual,
  leaveBalance,
  regularEntitlement,
} from '@/domain/leave/entitlement';
import { type LeaveIdea, bestLeave } from '@/domain/leave/planner';
import { type DatedMinutes, type Spell, sickSpells, spreadLeave } from '@/domain/leave/spread';
import { type Period, type PeriodRule, periodContaining } from '@/domain/time/periods';
import { type Shift, isOn } from '@/services/calendar/days';
import { actualDuty } from '@/services/hours/hours';

type Job = Row<'job'>;
export type Booking = Row<'leave_booking'>;
/** What a shift becomes while somebody is off. */
export const statusOf = (kind: TimeOff) => (kind === 'sick' ? 'sick' : 'leave');

/** The paid hours somebody would have worked. */
export const plannedMinutes = (job: Pick<Job, 'payOptions'>, shift: Shift) =>
  countHours({ ...actualDuty(shift), segments: shift.segments }, job.payOptions).paidMinutes;
const dated = (job: Job, shifts: Shift[]): DatedMinutes[] =>
  shifts.map((shift) => ({ date: shift.date, minutes: plannedMinutes(job, shift) }));

export function leaveYearOn(job: Pick<Job, 'payOptions'>, date: string): Period | null {
  const { leave } = job.payOptions;
  return leave ? periodContaining({ every: 'year', ...leave }, date) : null;
}
/** The same on every phone, so that merging two copies never makes two of one year. */
export const leaveYearId = (jobId: string, year: Period) => `${jobId}:${year.start}`;

export type Entitlement =
  | { from: 'contract'; minutes: number }
  | { from: 'law'; minutes: number }
  /** Built up from hours worked. `expected` adds what the rest of the rota would give. */
  | { from: 'hours'; minutes: number; expected: number; since: string | null }
  | { from: 'unknown'; reason: 'no_hours' | 'no_rate_in_law' | 'no_rules' };

const monthly: PeriodRule = { every: 'month', startDay: 1 };
/** The law gives irregular hours some leave on the last day of each pay period. */
function accrued(store: Store, job: Job, year: Period, today: string): Entitlement {
  const rule = job.payOptions.period ?? monthly;
  const starts = periodContaining(rule, year.start);
  const worked = store
    .shiftsBetween(starts.start, year.end)
    .filter(({ jobId, status }) => jobId === job.id && isOn(status))
    .map((shift) => ({ date: shift.date, minutes: countHours(actualDuty(shift)).workingMinutes }));
  let minutes = 0;
  let expected = 0;
  let period = starts;
  while (period.end <= year.end) {
    const { start, end } = period;
    const workedMinutes = worked
      .filter(({ date }) => date >= start && date <= end)
      .reduce((total, each) => total + each.minutes, 0);
    const found = irregularAccrual({
      workedMinutes,
      nation: job.nation,
      leaveYearStart: year.start,
    });
    if (!found.calculated)
      return {
        from: 'unknown',
        reason: found.reason === 'no_rate_in_law' ? 'no_rate_in_law' : 'no_rules',
      };
    expected += found.minutes;
    if (end < today) minutes += found.minutes;
    period = periodContaining(rule, dateOf(dayNumber(end) + 1));
  }
  const first = store.firstShift();
  return { from: 'hours', minutes, expected, since: first && first > year.start ? first : null };
}

/** What the user entered for this year, or else the last year before it. A contract carries on. */
export const contractMinutes = (store: Store, jobId: string, year: Period): number | null =>
  store.leaveYears(jobId).find(({ startDate }) => startDate <= year.start)?.entitlementMinutes ??
  null;

export function entitlementFor(store: Store, job: Job, year: Period, today: string): Entitlement {
  const own = contractMinutes(store, job.id, year);
  if (own !== null) return { from: 'contract', minutes: own };
  if (job.hours === 'irregular') return accrued(store, job, year, today);
  const weeklyMinutes = job.contractedWeeklyMinutes;
  if (!weeklyMinutes) return { from: 'unknown', reason: 'no_hours' };
  const found = regularEntitlement({
    ...{ weeklyMinutes, daysPerWeek: job.payOptions.leave?.daysPerWeek ?? 5 },
    ...{ nation: job.nation, leaveYear: year },
    ...{ employmentStart: job.startDate ?? undefined, employmentEnd: job.endDate ?? undefined },
  });
  return found.calculated
    ? { from: 'law', minutes: found.minutes }
    : { from: 'unknown', reason: 'no_rules' };
}

export type BookingLine = Booking & {
  /** Shifts on these days that are still marked as work, such as ones a pattern added later. */
  stillOn: number;
};
export type LeaveYear = {
  entitlement: Entitlement;
  carriedOverMinutes: number;
  /** Null when there is no entitlement to take it from. */
  balance: LeaveBalance | null;
  taken: number;
  booked: number;
  bookings: BookingLine[];
  /** Annual leave put straight on the calendar, without a booking. */
  single: Shift[];
};

export function readLeaveYear(
  store: Store,
  { job, year, today }: { job: Job; year: Period; today: string },
): LeaveYear {
  const own = store.timeOff(year.start, year.end).filter(({ jobId }) => jobId === job.id);
  const shifts = store.shiftsBetween(year.start, year.end).filter(({ jobId }) => jobId === job.id);
  const annual = own.filter(({ kind }) => kind === 'annual');
  const single = shifts.filter(
    ({ status, leaveBookingId }) => status === 'leave' && leaveBookingId === null,
  );
  const bookings = [
    ...annual.flatMap((booking) => spreadLeave(booking, dated(job, store.shiftsOff(booking.id)))),
    ...dated(job, single),
  ];
  const entitlement = entitlementFor(store, job, year, today);
  const carriedOverMinutes =
    store.get('leave_year', leaveYearId(job.id, year))?.carriedOverMinutes ?? 0;
  const entitlementMinutes = entitlement.from === 'unknown' ? 0 : entitlement.minutes;
  const balance = leaveBalance({
    ...{ entitlementMinutes, carriedOverMinutes, bookings, leaveYear: year, today },
  });
  return {
    ...{ entitlement, carriedOverMinutes, single },
    ...{ taken: balance.taken, booked: balance.booked },
    balance: entitlement.from === 'unknown' ? null : balance,
    bookings: own
      .filter(({ kind }) => kind !== 'sick')
      .map((booking) => ({
        ...booking,
        stillOn: shifts.filter(
          ({ date, status }) =>
            isOn(status) && date >= booking.startDate && date <= booking.endDate,
        ).length,
      })),
  };
}

/** What a booking would cover: shifts still on, and ones already off on those days. */
export function shiftsToTakeOff(
  store: Store,
  booking: Pick<Booking, 'jobId' | 'startDate' | 'endDate' | 'kind'> & { id: string },
): Shift[] {
  return store
    .shiftsBetween(booking.startDate, booking.endDate)
    .filter(
      ({ jobId, status, leaveBookingId }) =>
        jobId === booking.jobId &&
        (isOn(status) ||
          leaveBookingId === booking.id ||
          (leaveBookingId === null && status === statusOf(booking.kind))),
    );
}

const letGo = (store: Store, shift: Shift) =>
  store.save('shift', { ...shift, status: 'planned', leaveBookingId: null, userEdited: true });

/** Books time off, or changes a booking, and marks the shifts it covers. One undo step. */
export function saveTimeOff(store: Store, booking: NewRow<'leave_booking'>) {
  store.change('leave', () => {
    const kind = booking.kind ?? 'annual';
    const covered = shiftsToTakeOff(store, { ...booking, kind });
    const keep = new Set(covered.map(({ id }) => id));
    store.shiftsOff(booking.id).forEach((shift) => keep.has(shift.id) || letGo(store, shift));
    store.save('leave_booking', { ...booking, kind });
    for (const shift of covered)
      store.save('shift', {
        ...shift,
        ...{ status: statusOf(kind), leaveBookingId: booking.id, userEdited: true },
      });
  });
}
/** The shifts go back to being worked. */
export function cancelTimeOff(store: Store, id: string) {
  store.change('leave', () => {
    store.shiftsOff(id).forEach((shift) => letGo(store, shift));
    store.remove('leave_booking', id);
  });
}

/**
 * When one shift of a booking is worked after all, its hours go back to the allowance. Call it
 * inside the change that saves `after`, which is null when the shift is being deleted.
 */
export function keepBookingRight(
  store: Store,
  before: Shift | undefined,
  after: NewRow<'shift'> | null,
): string | null {
  const id = before?.leaveBookingId;
  if (!before || !id) return after?.leaveBookingId ?? null;
  const off = after && (after.status === 'leave' || after.status === 'sick');
  const booking = store.get('leave_booking', id);
  if (off || !booking) return id;
  const job = store.get('job', before.jobId);
  const minutes = job ? plannedMinutes(job, before) : 0;
  store.save('leave_booking', { ...booking, minutes: Math.max(0, booking.minutes - minutes) });
  return null;
}

export type SickSpell = Spell & { bookingId: string | null };
/** Spells of sickness that touch these days, newest first. */
export function readSickness(store: Store, job: Job, period: Period): SickSpell[] {
  const shifts = store
    .shiftsBetween(period.start, period.end)
    .filter(({ jobId }) => jobId === job.id);
  const booked = store
    .timeOff(period.start, period.end)
    .filter(({ jobId, kind }) => jobId === job.id && kind === 'sick')
    .map((booking) => ({
      ...{ start: booking.startDate, end: booking.endDate, minutes: booking.minutes },
      shifts: store.shiftsOff(booking.id).length,
    }));
  const single = shifts
    .filter(({ status, leaveBookingId }) => status === 'sick' && leaveBookingId === null)
    .map((shift) => ({
      ...{ start: shift.date, end: shift.date, shifts: 1 },
      minutes: plannedMinutes(job, shift),
    }));
  const worked = shifts.filter(({ status }) => isOn(status)).map(({ date }) => date);
  const bookings = store.timeOff(period.start, period.end);
  return sickSpells([...booked, ...single], worked)
    .reverse()
    .map((spell) => ({
      ...spell,
      bookingId:
        bookings.find(
          ({ jobId, kind, startDate, endDate }) =>
            jobId === job.id &&
            kind === 'sick' &&
            startDate === spell.start &&
            endDate === spell.end,
        )?.id ?? null,
    }));
}

const AROUND = 14;
/** The longest breaks for the fewest shifts, with the leave in `month`. */
export function planLeave(
  store: Store,
  options: { job: Job; month: Period; today: string; maxShifts: number; budgetMinutes: number },
): LeaveIdea[] {
  const { job, month, today, maxShifts, budgetMinutes } = options;
  if (month.end < today) return [];
  const [early, late] = [-AROUND, AROUND];
  const begin = dateOf(dayNumber(month.start) + early);
  const from = begin < today ? today : begin;
  const to = dateOf(dayNumber(month.end) + late);
  const shifts = store.shiftsBetween(from, to).filter(({ status }) => isOn(status));
  const workMinutes = new Map<string, number>();
  const blocked = new Set<string>();
  for (const shift of shifts) {
    if (shift.jobId !== job.id) blocked.add(shift.date);
    else
      workMinutes.set(shift.date, (workMinutes.get(shift.date) ?? 0) + plannedMinutes(job, shift));
  }
  return bestLeave({ workMinutes, blocked, from, to, maxShifts, budgetMinutes, within: month });
}
