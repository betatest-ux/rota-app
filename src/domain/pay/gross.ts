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
/** The shifts a rule is for, by the date they start. Left out means for ever. */
export type Dated = { startsOn?: string; endsOn?: string };
export type BaseRate = { amount: number; effectiveFrom: string; kind?: SegmentKind };
export type Enhancement = Dated & {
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
export type Overtime = Dated & {
  id?: string;
  per: 'day' | 'week' | 'month' | 'pay_period';
  afterMinutes: number;
  extra: Extra;
};
export type FlatPayment = Dated & {
  id: string;
  /** Once for each part of this kind, or once for the whole shift. */
  per: SegmentKind | 'shift';
  amount: number;
};
export type PayTerms = CountOptions & {
  baseRates: BaseRate[];
  enhancements?: Enhancement[];
  /**
   * For contracted hours, use a weekly threshold equal to them. Where several apply to the same
   * minute, such as after 40 hours and after 48, only the highest is paid.
   */
  overtime?: Overtime | Overtime[];
  combine?: 'stack' | 'highest';
  flatPayments?: FlatPayment[];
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

const isOn = (rule: Dated, date: string) =>
  (!rule.startsOn || date >= rule.startsOn) && (!rule.endsOn || date <= rule.endsOn);

const extraRate = (extra: Extra, base: number) =>
  extra.type === 'amount' ? extra.amount : (base * extra.basisPoints) / 10_000;

/** Null when the user has not said what they are paid on that date. */
export function rateOn(rates: BaseRate[], date: string, kind: SegmentKind): number | null {
  const latest = (own: BaseRate[]) =>
    own
      .filter((rate) => rate.effectiveFrom <= date)
      .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0];
  const found =
    latest(rates.filter((rate) => rate.kind === kind)) ??
    latest(rates.filter((rate) => !rate.kind));
  return found?.amount ?? null;
}
function baseRate(rates: BaseRate[], date: string, kind: SegmentKind): number {
  const rate = rateOn(rates, date, kind);
  if (rate === null) throw new RangeError(`No hourly rate for ${date}`);
  return rate;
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
  const { combine = 'stack', flatPayments = [] } = terms;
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
    const enhancements = (terms.enhancements ?? []).filter((rule) => isOn(rule, duty.date));
    const overtimes = [terms.overtime ?? []].flat().map((rule, i) => ({
      ...{ rule, on: isOn(rule, duty.date) },
      // Hours worked before a rule starts still count towards its threshold.
      key: `${i} ${overtimeKey(rule.per, duty, period)}`,
    }));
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
        const all = minutes[i]!;
        /** How much of the end of this slice is past each threshold, longest first. */
        const over = overtimes
          .map(({ rule, on, key }) => {
            const total = (soFar.get(key) ?? 0) + all;
            soFar.set(key, total);
            const past = on ? Math.min(all, Math.max(0, total - rule.afterMinutes)) : 0;
            return { rule, past, rate: extraRate(rule.extra, base) };
          })
          .filter(({ past }) => past > 0)
          .sort((a, b) => b.past - a.past);
        if (!inPeriod) return;
        const matching = enhancements.filter((rule) =>
          applies(rule, rule.wholeShift ? duty.start : slice.start, segment.kind, bankHolidays),
        );
        const extras = matching.map((rule) => ({
          kind: 'enhancement' as const,
          id: rule.id,
          rate: extraRate(rule.extra, base),
        }));
        const addExtras = (length: number, reached: typeof over) => {
          const own: { kind: PayLine['kind']; id: string; rate: number }[] = [...extras];
          const best = [...reached].sort((a, b) => b.rate - a.rate)[0];
          if (best) {
            own.push({ kind: 'overtime', id: best.rule.id ?? 'overtime', rate: best.rate });
          }
          own.sort((a, b) => b.rate - a.rate);
          for (const extra of combine === 'highest' ? own.slice(0, 1) : own) {
            if (length > 0) add(extra.kind, extra.id, extra.rate, length);
          }
        };
        addExtras(all - (over[0]?.past ?? 0), []);
        over.forEach(({ past }, at) =>
          addExtras(past - (over[at + 1]?.past ?? 0), over.slice(0, at + 1)),
        );
      });
      if (!inPeriod) continue;
      add('basic', 'basic', base, paid);
      // Pay for rest breaks and for time that is not work is left out (2015 Regulations, reg. 10(h)).
      const breakMinutes = allTime ? (segment.paidBreakMinutes ?? 0) : 0;
      countedPay += (base * Math.min(paid - breakMinutes, counts.minimumWageMinutes)) / 60;
    }
    if (!inPeriod) continue;
    for (const payment of flatPayments.filter((each) => isOn(each, duty.date))) {
      const { id, per, amount } = payment;
      const count =
        per === 'shift' ? 1 : duty.segments.filter((segment) => segment.kind === per).length;
      if (amount > 0 && count > 0) add('flat', id, amount, 0, count);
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
