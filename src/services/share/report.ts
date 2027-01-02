import type { Row, Store } from '@/db/store';
import { dateOf, dayNumber } from '@/domain/calendar/grid';
import { type HourCounts, countHours } from '@/domain/hours/count';
import { sumOf } from '@/domain/hours/totals';
import { csvFile } from '@/domain/share/outputs';
import { resolveDuty } from '@/domain/shifts/duty';
import type { Period } from '@/domain/time/periods';
import { wallClock } from '@/domain/time/london';
import { t } from '@/i18n/en-GB';
import { type PeriodHours, actualDuty, periodOn, readHours } from '@/services/hours/hours';
import { type PayEstimate, payPeriodOn, readPay } from '@/services/pay/pay';

import { A4, esc, page } from './html';

export type ReportChoice = {
  period: Period;
  /** Null for every job. Pay is worked out for each job by itself. */
  jobId: string | null;
  withPay: boolean;
  /** Whole minutes since 1970. */
  now: number;
  name: string;
};
type ReportShift = HourCounts & {
  date: string;
  job: string;
  shift: string;
  start: number;
  end: number;
  times: string;
  status: string;
};
type JobPay = { job: string; period: Period; estimate: PayEstimate | null };
export type Report = {
  period: Period;
  shifts: ReportShift[];
  hours: PeriodHours;
  manyJobs: boolean;
  /** Null unless the user asked for a pay report. */
  pay: JobPay[] | null;
};

/** One line for each pay period that starts in a whole year, or the time itself if it is shorter. */
function payPeriods(job: Row<'job'>, period: Period): Period[] {
  if (dayNumber(period.end) - dayNumber(period.start) < 300) return [period];
  const found: Period[] = [];
  let date = period.start;
  while (date <= period.end) {
    const next = payPeriodOn(job, date) ?? periodOn('month', date, { weekStart: 0, job })!;
    if (next.start >= period.start) found.push(next);
    date = dateOf(dayNumber(next.end) + 1);
  }
  return found;
}

export function readReport(store: Store, choice: ReportChoice): Report {
  const { period, jobId, withPay, now } = choice;
  const jobs = store.jobs().filter(({ id }) => jobId === null || id === jobId);
  const jobOf = new Map(jobs.map((job) => [job.id, job]));
  const types = new Map(store.shiftTypes().map(({ id, name }) => [id, name]));
  const shifts = store.shiftsBetween(period.start, period.end).flatMap((shift): ReportShift[] => {
    const job = jobOf.get(shift.jobId);
    if (!job || shift.status === 'cancelled' || shift.status === 'swapped') return [];
    const off = shift.status === 'leave' || shift.status === 'sick';
    const duty = off ? { ...shift, actualSegments: null } : actualDuty(shift);
    const { start, end } = resolveDuty(duty);
    const planned = t.dates.shiftTimes(shift.segments);
    const times = t.dates.shiftTimes(duty.segments);
    return [
      {
        ...countHours(duty, job.payOptions),
        ...{ date: shift.date, job: job.name, start, end, times },
        shift: types.get(shift.shiftTypeId ?? '') ?? t.calendar.shift,
        status:
          shift.status === 'sick'
            ? t.reports.sick
            : shift.status === 'leave'
              ? t.reports.leave
              : shift.status !== 'worked' && end > now
                ? t.reports.planned
                : times === planned
                  ? t.reports.assumed
                  : t.reports.changed(planned),
      },
    ];
  });
  const pay = withPay
    ? jobs.flatMap((job) =>
        payPeriods(job, period).flatMap((own): JobPay[] => {
          const estimate = readPay(store, { job, period: own, now });
          if ('missingRateOn' in estimate) return [{ job: job.name, period: own, estimate: null }];
          return estimate.total === 0 ? [] : [{ job: job.name, period: own, estimate }];
        }),
      )
    : null;
  return {
    ...{ period, shifts, pay, hours: readHours(store, { period, jobId, now }) },
    manyJobs: jobs.length > 1,
  };
}

/** What a job's pay is made of, in the same words as the Pay tab. */
function payLines({ estimate }: JobPay): { label: string; detail: string; amount: number }[] {
  if (!estimate) return [];
  const { pay, leave, rolledUp } = estimate;
  return [
    ...pay.lines.map((line) => ({
      label: t.pay.lineNames[line.kind],
      detail: t.pay.line(line),
      amount: line.amount,
    })),
    ...(leave.minutes > 0
      ? [{ label: t.pay.leave, detail: t.dates.length(leave.minutes), amount: leave.amount }]
      : []),
    ...(rolledUp > 0 ? [{ label: t.pay.rolledUp, detail: '', amount: rolledUp }] : []),
  ];
}
const totalPay = (pay: JobPay[]) =>
  pay.reduce((total, { estimate }) => total + (estimate?.total ?? 0), 0);
const periodName = (pay: JobPay, manyJobs: boolean) =>
  `${t.reports.forPeriod(pay.period.start, pay.period.end)}${manyJobs ? `, ${pay.job}` : ''}`;

const inHours = (minutes: number) => Number((minutes / 60).toFixed(2));
const pounds = (amount: number) => Number((amount / 10_000).toFixed(2));

export function reportCsv({ shifts, pay, manyJobs }: Report): string {
  const { columns, decimal } = t.reports;
  const rows: (string | number)[][] = [
    [
      ...[columns.date, columns.job, columns.shift, columns.start, columns.end],
      ...[decimal.working, decimal.wage, decimal.paid, columns.status],
    ],
    ...shifts.map((shift) => [
      ...[shift.date, shift.job, shift.shift],
      ...[wallClock(shift.start).time, wallClock(shift.end).time],
      ...[inHours(shift.workingMinutes), inHours(shift.minimumWageMinutes)],
      ...[inHours(shift.paidMinutes), shift.status],
    ]),
  ];
  if (pay) {
    rows.push([], [t.reports.payHelp], [t.reports.columns.shift, t.reports.line, t.reports.amount]);
    for (const each of pay) {
      const { start, end } = each.period;
      rows.push([periodName(each, manyJobs)]);
      if (!each.estimate) rows.push([t.reports.missingRate(start, end)]);
      payLines(each).forEach(({ label, detail, amount }) =>
        rows.push([label, detail, pounds(amount)]),
      );
    }
    rows.push([t.reports.allPay, '', pounds(totalPay(pay))]);
  }
  return csvFile(rows);
}

const row = (cells: string[], from: number, kind = '') =>
  `<tr class="${kind}">${cells
    .map((cell, i) => `<td${i >= from ? ' class="number"' : ''}>${cell}</td>`)
    .join('')}</tr>`;

export function reportHtml(report: Report, choice: ReportChoice) {
  const { shifts, hours, pay, manyJobs, period } = report;
  const { columns, counted } = t.reports;
  const name = choice.name.trim();
  const counts = (each: HourCounts) =>
    [each.workingMinutes, each.minimumWageMinutes, each.paidMinutes].map(t.dates.shortLength);
  const heads = [
    ...[columns.date, ...(manyJobs ? [columns.job] : []), columns.shift, columns.times],
    ...[columns.working, columns.wage, columns.paid],
  ];
  const first = heads.length - 3;
  const totals: [string, HourCounts][] = [
    [t.reports.worked, hours.done],
    [t.reports.toCome, hours.toCome],
    [t.reports.leave, hours.leave],
    [t.reports.sick, hours.sick],
  ];
  const used = totals.filter(([, each]) => each.workingMinutes + each.paidMinutes > 0);
  const summary = used.map(([label, each]) => row([label, ...counts(each)], 1));
  if (used.length > 1) {
    summary.push(row([t.reports.total, ...counts(sumOf(...used.map(([, e]) => e)))], 1, 'total'));
  }
  const body = [
    `<h1>${esc(pay ? t.reports.payTitle(name) : t.reports.hoursTitle(name))}</h1>`,
    `<p class="soft">${t.sharing.range(period.start, period.end)}. ${t.reports.made(wallClock(choice.now).date)}</p>`,
    `<h2>${t.reports.total}</h2>`,
    `<table><thead><tr><th></th>${[columns.working, columns.wage, columns.paid]
      .map((head) => `<th class="number">${head}</th>`)
      .join('')}</tr></thead>${summary.join('')}</table>`,
    ...(pay ? payHtml(pay, manyJobs) : []),
    `<h2>${t.hours.tab}</h2>`,
    `<table><thead><tr>${heads
      .map((head, i) => `<th${i >= first ? ' class="number"' : ''}>${head}</th>`)
      .join('')}</tr></thead>${shifts
      .map((shift) =>
        row(
          [
            `<span class="whole">${t.sharing.day(shift.date)}</span>`,
            ...(manyJobs ? [esc(shift.job)] : []),
            `${esc(shift.shift)}<br><span class="soft">${shift.status}</span>`,
            ...[`<span class="whole">${shift.times}</span>`, ...counts(shift)],
          ],
          first,
        ),
      )
      .join('')}</table>`,
    `<h2>${counted.title}</h2>`,
    ...counted.lines.map((line) => `<p>${line}</p>`),
    `<p class="soft foot">${t.sharing.madeWith}</p>`,
  ];
  return { html: page(body.join('\n'), { margin: '1.2cm' }), size: A4 };
}

function payHtml(pay: JobPay[], manyJobs: boolean): string[] {
  return [
    ...pay.flatMap((each) => [
      `<h2>${esc(periodName(each, manyJobs))}</h2>`,
      each.estimate
        ? `<table>${payLines(each)
            .map(({ label, detail, amount }) => row([label, detail, t.pay.money(amount)], 2))
            .join(
              '',
            )}${row([t.reports.total, '', t.pay.money(each.estimate.total)], 2, 'total')}</table>`
        : `<p>${t.reports.missingRate(each.period.start, each.period.end)}</p>`,
    ]),
    ...(pay.length > 1 ? [`<h2>${t.reports.allPay}: ${t.pay.money(totalPay(pay))}</h2>`] : []),
    `<p class="soft">${t.reports.estimate}</p>`,
  ];
}
