import { type NewRow, type Store, patternShiftId } from '@/db/store';
import { addDays, weekday } from '@/domain/time/periods';
import { patternDays, templates } from '@/domain/patterns/pattern';
import type { SegmentInput } from '@/domain/shifts/duty';

/*
 * A large made-up rota with something in every table: three jobs over five years. Used by the
 * tests and by the check on a real phone. It never goes near the user's own rota.
 */
export const SAMPLE_FROM = '2022-01-03';
export const SAMPLE_TO = '2026-12-31';
const AWKWARD_TEXT = "Zoë’s “keys” – 5% \\ 'quoted'\n日本 👩🏽‍⚕️";

const late: SegmentInput[] = [
  { kind: 'work', start: '14:00', end: '22:00', unpaidBreakMinutes: 30 },
];
const nightDuty: SegmentInput[] = [
  { kind: 'work', start: '14:00', end: '23:00', paidBreakMinutes: 20 },
  { kind: 'sleep_in', start: '23:00', end: '07:00' },
  { kind: 'work', start: '07:00', end: '09:00' },
];
const waking: SegmentInput[] = [{ kind: 'waking_night', start: '21:30', end: '07:30' }];

export function fillWithSampleRota(store: Store): void {
  const look = { icon: null, hidden: false, position: 0 };
  const jobs: { id: string; segments: SegmentInput[]; cycle: (t: string) => (string | null)[] }[] =
    [
      { id: 'job-a', segments: nightDuty, cycle: templates.fourOnFourOff },
      { id: 'job-b', segments: late, cycle: templates.twoOnTwoOff },
      { id: 'job-c', segments: waking, cycle: templates.twoTwoThree },
    ];
  store.change('sample', () => {
    jobs.forEach(({ id, segments, cycle }, position) => {
      store.save('job', {
        id,
        name: `${id} ${AWKWARD_TEXT}`,
        employer: 'Example Care',
        workplace: 'Oak House',
        colour: '#0f5257',
        nation: 'england',
        hours: position === 2 ? 'irregular' : 'fixed',
        contractedWeeklyMinutes: 2250,
        startDate: SAMPLE_FROM,
        payOptions: { suitableSleepingFacilities: true, hourly: { sleep_in: 'active' } },
        position,
      });
      const type = `${id}-type`;
      const shared = { jobId: id, name: 'Duty', shortCode: 'D', colour: '#a04f1c' };
      store.save('shift_type', { id: type, ...shared, ...look, segments });
      store.save('pattern', { id: `${id}-pattern`, jobId: id, name: 'Main' });
      store.save('pattern_version', {
        id: `${id}-v1`,
        patternId: `${id}-pattern`,
        effectiveFrom: SAMPLE_FROM,
        anchor: SAMPLE_FROM,
        cycle: cycle(type),
      });
      store.save('leave_year', {
        id: `${id}:2026-04-01`,
        jobId: id,
        startDate: '2026-04-01',
        endDate: '2027-03-31',
        unit: 'hours',
        carriedOverMinutes: 480,
      });
      store.save('leave_booking', {
        id: `${id}-leave`,
        jobId: id,
        startDate: '2026-08-03',
        endDate: '2026-08-16',
        minutes: 2400,
        note: AWKWARD_TEXT,
      });
      const rule = {
        jobId: id,
        effectiveFrom: SAMPLE_FROM,
        segmentKinds: [],
        days: [],
        bankHolidays: false,
        wholeShift: false,
        priority: 0,
      };
      store.save('pay_rule', { ...rule, id: `${id}-base`, kind: 'base', amount: 127_100 });
      store.save('pay_rule', {
        ...rule,
        id: `${id}-weekend`,
        kind: 'enhancement',
        basisPoints: 2500,
        days: [5, 6],
      });
      const pattern = { id: `${id}-pattern`, cycle: cycle(type), anchor: SAMPLE_FROM };
      for (const { date } of patternDays(pattern, SAMPLE_FROM, SAMPLE_TO)) {
        const onLeave = date >= '2026-08-03' && date <= '2026-08-16';
        const weekend = weekday(date) >= 5;
        const shift: NewRow<'shift'> = {
          id: patternShiftId(pattern.id, date),
          jobId: id,
          date,
          shiftTypeId: type,
          status: onLeave ? 'leave' : 'worked',
          origin: 'pattern',
          segments,
          patternVersionId: `${id}-v1`,
          patternDate: date,
          userEdited: weekend,
          ...(onLeave && { leaveBookingId: `${id}-leave` }),
          ...(weekend && { note: AWKWARD_TEXT, actualSegments: segments, actualReason: 'Covered' }),
        };
        store.save('shift', shift);
      }
      for (let start = '2026-01-05'; start < SAMPLE_TO; start = addDays(start, 28)) {
        const period = `${id}:${start}`;
        const endDate = addDays(start, 27);
        store.save('pay_period', { id: period, jobId: id, startDate: start, endDate });
        store.save('payslip', {
          id: period,
          payPeriodId: period,
          minutes: 9_000,
          gross: 19_065_000,
          deductions: [{ name: 'Tax', amount: 1_500_000 }],
          net: 17_565_000,
        });
      }
      const first = patternShiftId(pattern.id, SAMPLE_FROM);
      store.save('attachment', { id: `${id}-pic`, shiftId: first, file: `${id}.jpg`, addedAt: 1 });
    });
    store.save('appointment', {
      id: 'dentist',
      title: AWKWARD_TEXT,
      startDate: '2026-05-06',
      startTime: '09:30',
      endDate: '2026-05-06',
      endTime: '10:00',
      colour: '#000000',
    });
    store.save('reminder', {
      ...{ id: 'hour-before', jobId: 'job-a', kind: 'shift', shiftTypeIds: [], enabled: true },
      ...{ lead: { minutesBefore: 60 }, loud: true, sound: 'bells' },
    });
    store.save('other_rota', {
      ...{ id: 'sam', name: 'Sam', snapshot: 'MSWC1|2027-01-04|Sam|0700-1430|A.A' },
    });
    store.save('setting', { id: 'weekStart', value: { day: 0 } });
  });
  // So that there is a deletion to carry across too.
  const second = patternShiftId('job-a-pattern', addDays(SAMPLE_FROM, 1));
  store.change('sample', () => store.remove('shift', second));
}
