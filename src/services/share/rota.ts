import type { Store } from '@/db/store';
import { inkOn, isColour } from '@/domain/calendar/colour';
import { dateOf, dayNumber, monthGrid, monthNumber } from '@/domain/calendar/grid';
import { calendarFile, csvFile } from '@/domain/share/outputs';
import { resolveDuty } from '@/domain/shifts/duty';
import { wallClock } from '@/domain/time/london';
import { t } from '@/i18n/en-GB';
import { isOn } from '@/services/calendar/days';
import { actualDuty } from '@/services/hours/hours';

import { A4, REM, esc, page } from './html';

export type RotaChoice = {
  from: string;
  to: string;
  /** Null for every job. */
  jobId: string | null;
  /** The name of each shift type, or only "Work". */
  names: boolean;
  timeOff: boolean;
};
/** Everything that leaves the phone when a rota is shared. There is no pay or note to leave out. */
export type SharedShift = {
  id: string;
  date: string;
  title: string;
  code: string;
  colour: string;
  /** False on leave or off sick. */
  on: boolean;
  times: string;
  start: number;
  end: number;
  job: string;
};
export type SharedRota = { from: string; to: string; shifts: SharedShift[]; manyJobs: boolean };

export function readSharedRota(store: Store, choice: RotaChoice): SharedRota {
  const { from, to, jobId, names, timeOff } = choice;
  const jobs = new Map(store.jobs().map((job) => [job.id, job]));
  const types = new Map(store.shiftTypes().map((type) => [type.id, type]));
  const shifts = store
    .shiftsBetween(from, to)
    .filter((shift) => jobId === null || shift.jobId === jobId)
    .filter(({ status }) => isOn(status) || (timeOff && (status === 'leave' || status === 'sick')))
    .map((shift): SharedShift => {
      const on = isOn(shift.status);
      const type = types.get(shift.shiftTypeId ?? '');
      const duty = actualDuty(shift);
      const { start, end } = resolveDuty(duty);
      const job = jobs.get(shift.jobId);
      const title = !on
        ? shift.status === 'sick'
          ? t.reports.sick
          : t.reports.leave
        : names
          ? (type?.name ?? t.calendar.shift)
          : t.calendars.work;
      return {
        ...{ id: shift.id, date: shift.date, title, on, start, end, job: job?.name ?? '' },
        code: on && names ? (type?.shortCode ?? title.slice(0, 2)) : title,
        colour: names ? (type?.colour ?? job?.colour ?? '#0f5257') : '#0f5257',
        times: on ? t.dates.shiftTimes(duty.segments) : '',
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start);
  return {
    ...{ from, to, shifts },
    manyJobs: new Set(shifts.map(({ job }) => job)).size > 1,
  };
}

type Words = { name: string; footer: boolean };
const title = (rota: SharedRota, { name }: Words) =>
  `${t.sharing.rota(name.trim())}, ${t.sharing.range(rota.from, rota.to)}`;

export function rotaText(rota: SharedRota, words: Words): string {
  const lines = rota.shifts.map((shift) =>
    t.sharing.line(shift.date, [
      ...[shift.title, shift.times, rota.manyJobs ? shift.job : ''].filter((part) => part !== ''),
    ]),
  );
  return [title(rota, words), '', ...lines, ...(words.footer ? ['', t.sharing.madeWith] : [])].join(
    '\n',
  );
}

export function rotaCsv(rota: SharedRota): string {
  const rows = rota.shifts.map((shift) => {
    const [start, end] = [wallClock(shift.start), wallClock(shift.end)];
    return [
      ...[shift.date, t.dates.weekdays[(dayNumber(shift.date) + 3) % 7]!, shift.title],
      ...(shift.on ? [start.time, end.time] : ['', '']),
      shift.job,
    ];
  });
  return csvFile([[...t.sharing.columns], ...rows]);
}

export const rotaCalendar = (rota: SharedRota, words: Words, now: number): string =>
  calendarFile(
    rota.shifts.filter(({ on }) => on),
    { now, name: t.sharing.rota(words.name.trim()) },
  );

const colours = ({ on, colour: wanted }: SharedShift) => {
  // A backup can come from anywhere, so this is checked before it goes into the page.
  const colour = isColour(wanted) ? wanted : '#0f5257';
  return on
    ? `background:${colour};color:${inkOn(colour)}`
    : `border:0.12rem solid ${colour};color:#172b2d;background:#fff`;
};

/** One month with the seven days across. */
function monthHtml(rota: SharedRota, date: string, firstWeekday: number): string {
  const month = date.slice(0, 7);
  const days = monthGrid(monthNumber(date), firstWeekday);
  const heads = Array.from(
    { length: 7 },
    (_, i) => `<th>${t.dates.weekdays[(firstWeekday + i) % 7]!.slice(0, 3)}</th>`,
  );
  const cell = (day: string) => {
    if (!day.startsWith(month)) return '<td class="out"></td>';
    const shifts = rota.shifts.filter((shift) => shift.date === day);
    const marks = shifts.map(
      (shift) =>
        `<div class="shift" style="${colours(shift)}"><b>${esc(shift.code)}</b>${esc(shift.times)}</div>`,
    );
    return `<td><span class="date">${Number(day.slice(8))}</span>${marks.join('')}</td>`;
  };
  const rows = Array.from({ length: days.length / 7 }, (_, i) =>
    days.slice(i * 7, i * 7 + 7),
  ).filter((row) => row.some((day) => day.startsWith(month)));
  return `<table class="month"><thead><tr>${heads.join('')}</tr></thead><tbody>${rows
    .map((row) => `<tr>${row.map(cell).join('')}</tr>`)
    .join('')}</tbody></table>`;
}

function listHtml(rota: SharedRota): { html: string; rows: number } {
  const byDate = new Map<string, SharedShift[]>();
  // A short time shows its days off too, as it would on a wall.
  const length = dayNumber(rota.to) - dayNumber(rota.from) + 1;
  for (let i = 0; length <= 31 && i < length; i++) {
    byDate.set(dateOf(dayNumber(rota.from) + i), []);
  }
  for (const shift of rota.shifts)
    byDate.set(shift.date, [...(byDate.get(shift.date) ?? []), shift]);
  const lines = [...byDate].flatMap(([date, shifts]) =>
    shifts.length === 0
      ? [`<tr><td>${t.sharing.day(date)}</td><td class="soft">${t.sharing.off}</td><td></td></tr>`]
      : shifts.map(
          (shift, i) =>
            `<tr><td class="whole">${i === 0 ? t.sharing.day(date) : ''}</td><td><span class="mark" style="${colours(shift)}">${esc(shift.code)}</span>${
              shift.code === shift.title ? '' : ` ${esc(shift.title)}`
            }${rota.manyJobs ? ` <span class="soft">${esc(shift.job)}</span>` : ''}</td><td class="number">${esc(shift.times)}</td></tr>`,
        ),
  );
  return { html: `<table>${lines.join('')}</table>`, rows: lines.length };
}

const isMonth = ({ from, to }: SharedRota) =>
  from.endsWith('-01') &&
  from.slice(0, 7) === to.slice(0, 7) &&
  dateOf(dayNumber(to) + 1).endsWith('-01');
/** In a picture of a long time the writing would be too small to read. */
export const fitsPicture = (rota: SharedRota) => isMonth(rota) || listHtml(rota).rows <= 45;

/** The same page for a PDF and for a picture, except that a picture is only as tall as it needs. */
export function rotaHtml(
  rota: SharedRota,
  words: Words & { weekStart: number },
  kind: 'pdf' | 'png',
): { html: string; size: { width: number; height: number } } {
  const list = isMonth(rota) ? null : listHtml(rota);
  const body = `<h1>${esc(t.sharing.rota(words.name.trim()))}</h1>
<p class="soft">${isMonth(rota) ? t.sharing.monthName(rota.from) : t.sharing.range(rota.from, rota.to)}</p>
<div style="height:0.6rem"></div>${list?.html ?? monthHtml(rota, rota.from, words.weekStart)}
${words.footer ? `<p class="soft foot">${t.sharing.madeWith}</p>` : ''}`;
  if (kind === 'pdf') return { html: page(body, { margin: '1.2cm' }), size: A4 };
  const rows = list ? list.rows * 2.5 : tallestMonth(rota, words.weekStart);
  return {
    html: page(`<div style="padding:1.5rem">${body}</div>`, { margin: '0' }),
    size: { width: A4.width, height: Math.ceil((rows + 10.5) * REM) },
  };
}
/** In `rem`. Days with two or more shifts make their week taller. */
function tallestMonth(rota: SharedRota, firstWeekday: number): number {
  const days = monthGrid(monthNumber(rota.from), firstWeekday);
  let total = 2;
  for (let i = 0; i < days.length; i += 7) {
    if (!days.slice(i, i + 7).some((day) => day.startsWith(rota.from.slice(0, 7)))) continue;
    const most = Math.max(
      ...days
        .slice(i, i + 7)
        .map((day) => rota.shifts.filter((shift) => shift.date === day).length),
    );
    total += Math.max(6.4, 1.8 + most * 3.2);
  }
  return total;
}
