import { countSegment, type CountOptions } from '../hours/count';
import { share } from '../hours/share';
import {
  resolveDuty,
  type Duty,
  type ResolvedDuty,
  type Segment,
  type SegmentKind,
} from '../shifts/duty';
import { toMinute, wallClock } from '../time/london';
import { addDays, mondayOf, weekday, type Period } from '../time/periods';

/** Money is in ten-thousandths of a pound. 5000 basis points is half as much again. */
export type Extra = { type: 'amount'; amount: number } | { type: 'percent'; basisPoints: number };
export type BaseRate = { amount: number; effectiveFrom: string; kind?: SegmentKind };
export type Enhancement = {
  id: string;
  extra: Extra;
  /** 0 is Monday, 6 is Sunday. Hours after midnight belong to the new day. */
  days?: number[];
  from?: string;
  to?: string;
  bankHolidays?: boolean;
  kinds?: SegmentKind[];
  /** The whole shift follows the day and time it starts, instead of hour by hour. */
  wholeShift?: boolean;
};
export type Overtime = {
  per: 'day' | 'week' | 'month' | 'pay_period';
  afterMinutes: number;
  extra: Extra;
};
export type PayTerms = CountOptions & {
  baseRates: BaseRate[];
  enhancements?: Enhancement[];
  /** For contracted hours, use a weekly threshold equal to them. */
  overtime?: Overtime;
  combine?: 'stack' | 'highest';
  flatPayments?: {
    sleep_in?: number;
    on_call_home?: number;
    on_call_site?: number;
    shift?: number;
  };
  /** Some employers pay a flat night when the clocks change. */
  clockChangePay?: 'real' | 'flat';
};

export type PayLine = {
  kind: 'basic' | 'enhancement' | 'overtime' | 'flat';
  id: string;
  /** Hourly, or for each payment on a flat line. */
  rate: number;
  minutes: number;
  count: number;
  amount: number;
};
export type GrossPay = {
  lines: PayLine[];
  total: number;
  paidMinutes: number;
  minimumWageMinutes: number;
  /** Basic pay for minimum wage hours. Extra rates and flat payments do not count by law. */
  minimumWagePay: number;
  leftOutOfMinimumWage: number;
};

const PENNY = 100;
const toPence = (amount: number) => Math.round(amount / PENNY) * PENNY;
/** Multiplies before dividing, so each line is rounded once and only once. */
const perHour = (rate: number, minutes: number) => toPence((rate * minutes) / 60);

const extraRate = (extra: Extra, base: number) =>
  extra.type === 'amount' ? extra.amount : (base * extra.basisPoints) / 10_000;

function baseRate(rates: BaseRate[], date: string, kind: SegmentKind): number {
  const latest = (own: BaseRate[]) =>
    own
      .filter((rate) => rate.effectiveFrom <= date)
      .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0];
  const found =
    latest(rates.filter((rate) => rate.kind === kind)) ??
    latest(rates.filter((rate) => !rate.kind));
  if (!found) throw new RangeError(`No hourly rate for ${date}`);
  return found.amount;
}

function applies(
  rule: Enhancement,
  minute: number,
  kind: SegmentKind,
  bankHolidays: ReadonlySet<string>,
) {
  const { date, time } = wallClock(minute);
  if (rule.kinds && !rule.kinds.includes(kind)) return false;
  if (rule.days && !rule.days.includes(weekday(date))) return false;
  if (rule.bankHolidays && !bankHolidays.has(date)) return false;
  if (rule.from === undefined || rule.to === undefined) return true;
  return rule.from < rule.to
    ? time >= rule.from && time < rule.to
    : time >= rule.from || time < rule.to;
}

/** Cuts a part wherever an enhancement, a day or the clocks could change. */
function cut(segment: Segment, rules: Enhancement[]): { start: number; minutes: number }[] {
  const times = new Set(['00:00', '01:00', ...rules.flatMap((r) => [r.from, r.to])]);
  const cuts = new Set([segment.start]);
  const last = wallClock(segment.end).date;
  for (let date = wallClock(segment.start).date; date <= last; date = addDays(date, 1)) {
    for (const time of times) {
      if (time === undefined) continue;
      for (const hour of ['earlier', 'later'] as const) {
        const at = toMinute(date, time, hour);
        if (at > segment.start && at < segment.end) cuts.add(at);
      }
    }
  }
  const starts = [...cuts].sort((a, b) => a - b);
  return starts.map((start, i) => ({ start, minutes: (starts[i + 1] ?? segment.end) - start }));
}

function overtimeKey(per: Overtime['per'], duty: ResolvedDuty, period: Period): string {
  if (per === 'day') return duty.date;
  if (per === 'week') return mondayOf(duty.date);
  if (per === 'month') return duty.date.slice(0, 7);
  return duty.date >= period.start && duty.date <= period.end ? 'period' : 'other';
}

/**
 * An estimate of gross pay for one job. A shift belongs to the period it starts in.
 * Pass shifts from before the period too, so weekly and monthly overtime starts at the right time.
 */
export function grossPay(options: {
  duties: Duty[];
  period: Period;
  terms: PayTerms;
  bankHolidays?: ReadonlySet<string>;
}): GrossPay {
  const { period, terms, bankHolidays = new Set<string>() } = options;
  const { enhancements = [], overtime, combine = 'stack', flatPayments = {} } = terms;
  const lines = new Map<string, PayLine>();
  const add = (kind: PayLine['kind'], id: string, rate: number, minutes: number, count = 0) => {
    const key = `${kind}|${id}|${rate}`;
    const line = lines.get(key) ?? { kind, id, rate, minutes: 0, count: 0, amount: 0 };
    lines.set(key, { ...line, minutes: line.minutes + minutes, count: line.count + count });
  };
  const soFar = new Map<string, number>();
  let paidMinutes = 0;
  let minimumWageMinutes = 0;
  let countedPay = 0;

  const duties = options.duties
    .filter((duty) => duty.date <= period.end)
    .map(resolveDuty)
    .sort((a, b) => a.start - b.start);
  for (const duty of duties) {
    const inPeriod = duty.date >= period.start;
    const key = overtime && overtimeKey(overtime.per, duty, period);
    for (const segment of duty.segments) {
      const counts = countSegment(segment, terms);
      const flat = terms.clockChangePay === 'flat' && counts.paidMinutes > 0;
      const allTime = counts.paidMinutes === segment.minutes - (segment.unpaidBreakMinutes ?? 0);
      const adjustment = flat && allTime ? segment.clockMinutes - segment.minutes : 0;
      const paid = Math.max(0, counts.paidMinutes + adjustment);
      if (inPeriod) {
        paidMinutes += paid;
        minimumWageMinutes += counts.minimumWageMinutes;
      }
      if (paid === 0) continue;

      const base = inPeriod ? baseRate(terms.baseRates, duty.date, segment.kind) : 0;
      const slices = cut(segment, enhancements);
      const minutes = share(
        paid,
        slices.map((slice) => slice.minutes),
      );
      slices.forEach((slice, i) => {
        const before = key ? (soFar.get(key) ?? 0) : 0;
        const all = minutes[i]!;
        if (key) soFar.set(key, before + all);
        if (!inPeriod) return;
        const over = overtime
          ? Math.min(all, Math.max(0, before + all - overtime.afterMinutes))
          : 0;
        const matching = enhancements.filter((rule) =>
          applies(rule, rule.wholeShift ? duty.start : slice.start, segment.kind, bankHolidays),
        );
        const extras = matching.map((rule) => ({
          kind: 'enhancement' as const,
          id: rule.id,
          rate: extraRate(rule.extra, base),
        }));
        const addExtras = (length: number, isOvertime: boolean) => {
          const own: { kind: PayLine['kind']; id: string; rate: number }[] = [...extras];
          if (isOvertime && overtime) {
            own.push({ kind: 'overtime', id: 'overtime', rate: extraRate(overtime.extra, base) });
          }
          own.sort((a, b) => b.rate - a.rate);
          for (const extra of combine === 'highest' ? own.slice(0, 1) : own) {
            if (length > 0) add(extra.kind, extra.id, extra.rate, length);
          }
        };
        addExtras(all - over, false);
        addExtras(over, true);
      });
      if (!inPeriod) continue;
      add('basic', 'basic', base, paid);
      // Pay for rest breaks and for time that is not work is left out (2015 Regulations, reg. 10(h)).
      const breakMinutes = allTime ? (segment.paidBreakMinutes ?? 0) : 0;
      countedPay += (base * Math.min(paid - breakMinutes, counts.minimumWageMinutes)) / 60;
    }
    if (!inPeriod) continue;
    if (flatPayments.shift) add('flat', 'shift', flatPayments.shift, 0, 1);
    for (const kind of ['sleep_in', 'on_call_home', 'on_call_site'] as const) {
      const amount = flatPayments[kind];
      const count = duty.segments.filter((segment) => segment.kind === kind).length;
      if (amount && count > 0) add('flat', kind, amount, 0, count);
    }
  }

  const finished = [...lines.values()].map((line) => ({
    ...line,
    rate: Math.round(line.rate),
    amount:
      line.kind === 'flat' ? toPence(line.rate * line.count) : perHour(line.rate, line.minutes),
  }));
  const sum = (list: PayLine[]) => list.reduce((total, line) => total + line.amount, 0);
  return {
    lines: finished,
    total: sum(finished),
    paidMinutes,
    minimumWageMinutes,
    minimumWagePay: Math.round(countedPay),
    leftOutOfMinimumWage: sum(finished.filter((line) => line.kind === 'flat')),
  };
}
