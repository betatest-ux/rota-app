import { createStore } from '@/db/store';
import { starterTypeId, starters } from '@/domain/calendar/starter';
import { writeSnapshot } from '@/domain/share/snapshot';
import { toMinute } from '@/domain/time/london';
import { addDays, weekday } from '@/domain/time/periods';
import { starterNames } from '@/i18n/en-GB/calendar';
import { setState } from '@/services/backup/device-state';
import { createActions } from '@/services/calendar/actions';
import { createPatterns } from '@/services/calendar/patterns';

import { openTestCalendar } from './support/node-sqlite';

/*
 * The made-up rota in the pictures for the stores (docs/store/listing.md). To save it for a phone:
 * STORE_ROTA=calendar.db npx jest tests/store-rota
 */
const [E, L, LSE, N] = (['early', 'late', 'late_sleep_early', 'waking_night'] as const).map(
  starterTypeId,
) as [string, string, string, string];
const cycle = [
  ...[E, L, null, LSE, null, null, null],
  ...[E, null, N, N, null, null, E],
  ...[E, E, L, null, null, LSE, null],
  ...[null, N, N, null, E, L, null],
];

test('the rota in the store pictures', () => {
  const today = new Date().toISOString().slice(0, 10);
  const first = `${addDays(`${today.slice(0, 7)}-01`, -1).slice(0, 7)}-01`;
  const monday = addDays(first, -weekday(first));
  // As if it had been set up back then, so that there are weeks gone by as well.
  const now = () => Date.parse(`${monday}T00:30Z`);
  const sql = openTestCalendar(process.env.STORE_ROTA);
  const store = createStore({ sql, now });
  // Without the reminder to back up, which would be in the first picture.
  setState(sql, 'backup.reminderClosed', { at: Date.now() });
  let ids = 0;
  const newId = () => `made-up-${++ids}`;
  const year = Number(today.slice(0, 4)) - (today.slice(5) < '04-01' ? 1 : 0);
  store.change('setUp', () => {
    store.save('job', {
      ...{ id: 'oak', name: 'Oak House', colour: '#0f5257', nation: 'england', position: 0 },
      ...{ hours: 'fixed', contractedWeeklyMinutes: 2250 },
      payOptions: {
        suitableSleepingFacilities: true,
        hourly: { sleep_in: 'active' },
        period: { every: 'month', startDay: 1 },
        leave: { startMonth: 4, startDay: 1, daysPerWeek: 4 },
      },
    });
    const rule = {
      ...{ jobId: 'oak', effectiveFrom: '2026-04-01', segmentKinds: [], days: [] },
      ...{ bankHolidays: false, wholeShift: false, priority: 0 },
    };
    store.save('pay_rule', { ...rule, id: 'rate', kind: 'base', amount: 132_000 });
    store.save('pay_rule', {
      ...{ ...rule, id: 'weekend', kind: 'enhancement', basisPoints: 2500, days: [5, 6] },
    });
    store.save('pay_rule', {
      ...{ ...rule, id: 'sleep-in', kind: 'flat', amount: 600_000, segmentKinds: ['sleep_in'] },
    });
    store.save('leave_year', {
      ...{ id: `oak:${year}-04-01`, jobId: 'oak', unit: 'hours', carriedOverMinutes: 0 },
      ...{ startDate: `${year}-04-01`, endDate: `${year + 1}-03-31`, entitlementMinutes: 12_600 },
    });
    // Somebody who works Monday to Friday.
    const days = Array.from({ length: 180 }, (_, i) => addDays(monday, i));
    const busy = days
      .filter((date) => weekday(date) < 5)
      .map((date) => ({ start: toMinute(date, '09:00'), end: toMinute(date, '17:00') }));
    const snapshot = writeSnapshot({ name: 'Sam', from: monday, to: days.at(-1)!, busy });
    store.save('other_rota', { id: 'sam', name: 'Sam', snapshot });
  });
  const withBreaks = starters.map((starter) => ({
    ...starter,
    segments: starter.segments.map((part) =>
      part.kind === 'sleep_in' ? part : { ...part, unpaidBreakMinutes: 30 },
    ),
  }));
  createActions(store, newId).addStarters(withBreaks, ({ id }) => starterNames[id]);
  createPatterns({ store, newId, now, keepCopy: () => {} }).apply({
    ...{ patternId: null, jobId: 'oak', name: 'Four-week rota', cycle },
    ...{ anchor: monday, from: monday },
  });
  const shifts = store.shiftsBetween(monday, addDays(today, 60));
  expect(shifts.length).toBeGreaterThan(40);
  expect(shifts.some(({ shiftTypeId }) => shiftTypeId === LSE)).toBe(true);
  sql.closeSync();
});
