import { createStore } from '@/db/store';
import { readText } from '@/domain/import/text';

import { openTestCalendar } from '../../../tests/support/node-sqlite';
import { type Report, readReport, reportCsv, reportHtml } from './report';
import { fitsPicture, readSharedRota, rotaCalendar, rotaCsv, rotaHtml, rotaText } from './rota';

const NOW = Date.parse('2027-01-20T12:00Z') / 60_000;
const month = { from: '2027-01-01', to: '2027-01-31' };

function setUp() {
  const store = createStore({ sql: openTestCalendar(), now: () => NOW * 60_000 });
  store.change('setUp', () => {
    const job = { nation: 'england' as const, hours: 'fixed' as const, payOptions: {} };
    store.save('job', {
      ...job,
      id: 'oak',
      name: 'Oak & <b>House</b>',
      colour: '#0f5257',
      position: 0,
    });
    const work = [{ kind: 'work' as const, start: '07:00', end: '15:00', unpaidBreakMinutes: 30 }];
    const type = { icon: null, hidden: false, status: 'planned' as const };
    store.save('shift_type', {
      ...{ ...type, id: 'e', name: 'Early', shortCode: 'E', colour: '#f4a259', position: 0 },
      segments: work,
    });
    store.save('pay_rule', {
      ...{ id: 'base', jobId: 'oak', kind: 'base', effectiveFrom: '2026-04-01', priority: 0 },
      ...{ segmentKinds: [], days: [], bankHolidays: false, wholeShift: false, amount: 131_234 },
    });
    const add = (date: string, part: object = {}) =>
      store.save('shift', {
        ...{ id: date, jobId: 'oak', shiftTypeId: 'e', date, status: 'planned', segments: work },
        ...{ origin: 'manual', userEdited: false, note: 'SECRETNOTE', ...part },
      });
    add('2027-01-05');
    add('2027-01-06', { status: 'worked', actualSegments: [{ ...work[0]!, end: '16:00' }] });
    add('2027-01-07', { status: 'sick' });
    add('2027-01-08', { status: 'cancelled' });
    add('2027-01-25');
  });
  return store;
}
const all = { ...month, jobId: null, names: true, timeOff: false };
const words = { name: '', footer: true };
const everything = (store: ReturnType<typeof setUp>, choice = all) => {
  const rota = readSharedRota(store, choice);
  const page = { ...words, weekStart: 0 };
  return [
    ...[rotaText(rota, words), rotaCsv(rota), rotaCalendar(rota, words, NOW)],
    ...[rotaHtml(rota, page, 'pdf').html, rotaHtml(rota, page, 'png').html],
  ];
};

describe('sharing a rota', () => {
  test('never has pay, notes, or time off nobody asked to include', () => {
    const store = setUp();
    for (const choice of [all, { ...all, to: '2027-01-15' }, { ...all, names: false }])
      for (const output of everything(store, choice)) {
        expect(output).not.toMatch(/£|13\.12|131234|131_234|SECRETNOTE|sick|cancelled/i);
        if (!choice.names) expect(output).not.toContain('Early');
      }
    expect(everything(store, { ...all, timeOff: true })[0]).toContain('Thu 7 Jan: Off sick');
  });

  test('a message that the app can read back in', () => {
    const text = rotaText(readSharedRota(setUp(), all), { name: 'Sam', footer: false });
    expect(text).toBe(
      'Sam’s rota, 1 to 31 Jan 2027\n\nTue 5 Jan: Early, 07:00 to 15:00\n' +
        'Wed 6 Jan: Early, 07:00 to 16:00\nMon 25 Jan: Early, 07:00 to 15:00',
    );
    const days = readText(text, { today: '2027-01-01' })!.people[0]!.days;
    expect(days.map(({ date }) => date)).toEqual(['2027-01-05', '2027-01-06', '2027-01-25']);
  });

  test('a page is safe to open, and a picture is as tall as it needs to be', () => {
    const store = setUp();
    store.change('a', () =>
      store.save('shift_type', {
        ...store.get('shift_type', 'e')!,
        shortCode: '<i>',
        name: '<script>',
      }),
    );
    const week = readSharedRota(store, { ...all, from: '2027-01-04', to: '2027-01-10' });
    const { html, size } = rotaHtml(week, { ...words, weekStart: 0 }, 'png');
    expect(html).not.toMatch(/<script>|<i>/);
    expect(html).toContain('Fri 8 Jan');
    expect(size.height).toBeLessThan(400);
    expect(fitsPicture(readSharedRota(store, all))).toBe(true);
  });
});

describe('a report', () => {
  const choice = {
    ...{ period: { start: month.from, end: month.to }, jobId: null, now: NOW, name: 'Sam' },
  };
  test('hours, with what happened to each shift, and no pay', () => {
    const report = readReport(setUp(), { ...choice, withPay: false });
    expect(report.shifts.map(({ status, paidMinutes }) => [status, paidMinutes])).toEqual([
      ['Worked as planned', 450],
      ['Worked, planned 07:00 to 15:00', 510],
      ['Off sick', 450],
      ['To come', 450],
    ]);
    const outputs = [reportCsv(report), reportHtml(report, { ...choice, withPay: false }).html];
    for (const output of outputs) expect(output).not.toMatch(/£|13\.12|SECRETNOTE/);
    expect(outputs[1]).toContain('Hours report for Sam');
    expect(outputs[1]).not.toContain('<b>House');
    expect(outputs[0]).toContain('2027-01-06,Oak & <b>House</b>,Early,07:00,16:00,8.5,8.5,8.5,');
  });
  test('pay, which adds up to what the Pay tab shows', () => {
    const withPay = { ...choice, withPay: true };
    const report: Report = readReport(setUp(), withPay);
    // 7.5, 8.5 and 7.5 hours, to the nearest penny.
    expect(report.pay).toMatchObject([{ estimate: { total: 3_084_000 } }]);
    expect(reportCsv(report)).toContain('Total estimated pay,,308.4');
    const { html } = reportHtml(report, withPay);
    expect(html).toContain('£308.40');
    expect(html).toContain('This is an estimate');
  });
  test('a year has a line for each month, and says when a rate is missing', () => {
    const store = setUp();
    const year = { ...choice, withPay: true, period: { start: '2027-01-01', end: '2027-12-31' } };
    expect(readReport(store, year).pay).toHaveLength(1);
    store.change('a', () => store.remove('pay_rule', 'base'));
    const report = readReport(store, year);
    expect(report.pay).toMatchObject([{ estimate: null, period: { start: '2027-01-01' } }]);
    expect(reportHtml(report, year).html).toContain('No hourly rate is set');
  });
  test('a rota from a tampered backup cannot put anything of its own in the page', () => {
    const store = setUp();
    const nasty = `#000"><img src="https://example.com/x">`;
    store.change('a', () => {
      const [early] = store.shiftTypes();
      store.save('shift_type', { ...early!, name: nasty, shortCode: nasty, colour: nasty });
    });
    const all = { ...month, jobId: null, names: true, timeOff: false };
    for (const choice of [all, { ...all, from: '2027-01-04', to: '2027-01-10' }]) {
      const words = { name: nasty, footer: true, weekStart: 0 };
      const { html } = rotaHtml(readSharedRota(store, choice), words, 'pdf');
      expect(html).not.toContain('<img');
      expect(html).toContain("default-src 'none'");
    }
  });
});
