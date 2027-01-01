import * as fs from 'node:fs';

import { createStore } from '@/db/store';
import { dateOf, dayNumber, monthGrid, monthNumber } from '@/domain/calendar/grid';
import { starters, starterTypeId } from '@/domain/calendar/starter';
import { createActions } from '@/services/calendar/actions';
import { readDays } from '@/services/calendar/days';

import { openTestCalendar } from './support/node-sqlite';

/** Two jobs, a shift on most days, and a few appointments, for five years around today. */
function fiveYears(path?: string) {
  const sql = openTestCalendar(path);
  let id = 0;
  const store = createStore({ sql, now: () => 1_800_000_000_000 + id });
  createActions(store, () => `a${++id}`).addStarters(starters, (starter) => ({
    ...{ name: starter.id.replaceAll('_', ' '), code: starter.id.slice(0, 2).toUpperCase() },
  }));
  store.change('add', () => {
    ['Oak House', 'Elm Lodge'].forEach((name, position) =>
      store.save('job', {
        ...{ id: `job${position}`, name, colour: ['#0f5257', '#8f2d56'][position]! },
        ...{ nation: 'england', hours: 'fixed', payOptions: {}, position },
      }),
    );
    const first = dayNumber('2024-07-01');
    for (let day = 0; day < 5 * 365; day++) {
      const starter = starters[day % 7]!;
      if (day % 7 < 5) {
        store.save('shift', {
          ...{ id: `s${day}`, jobId: day % 11 === 0 ? 'job1' : 'job0', date: dateOf(first + day) },
          ...{ shiftTypeId: starterTypeId(starter.id), status: 'planned', origin: 'manual' },
          ...{ segments: starter.segments, userEdited: true },
          note: day % 20 === 0 ? 'Bring the keys' : null,
        });
      }
      if (day % 17 === 0) {
        const date = dateOf(first + day);
        store.save('appointment', {
          ...{ id: `p${day}`, title: 'Dentist', startDate: date, endDate: date, colour: '#1c6dd0' },
        });
      }
    }
  });
  return store;
}

it('reads a month quickly out of five years', () => {
  const store = fiveYears();
  const read = (month: number) => {
    const grid = monthGrid(month, 0);
    return readDays(store, grid[0]!, grid[41]!);
  };
  const first = monthNumber('2024-08-01');
  read(first);
  const started = performance.now();
  for (let month = 0; month < 48; month++) expect(read(first + month)).toHaveLength(42);
  const each = (performance.now() - started) / 48;
  // About 1 ms here. A low-cost phone is 10 to 20 times slower, and has 16 ms for each frame.
  expect(each).toBeLessThan(8);
  if (process.env.SHOW_TIMES) console.log(`${each.toFixed(2)} ms a month`);
});

// `SAVE_ROTA=file npx jest tests/five-years` makes a rota to put on a test phone.
if (process.env.SAVE_ROTA) {
  it('saves the rota for a test phone', () => {
    fs.rmSync(process.env.SAVE_ROTA!, { force: true });
    fiveYears(process.env.SAVE_ROTA).db.$client.closeSync();
  });
}
