import * as fc from 'fast-check';

import { UNDO_LIMIT, changeMark } from '@/db/changes';
import { readContents } from '@/db/contents';
import { NewerVersionError, latestVersion, migrate, versionOf } from '@/db/migrations';
import { type UserTable, userTableNames, userTables } from '@/db/schema';
import { type NewRow, createStore } from '@/db/store';
import { getTableConfig } from 'drizzle-orm/sqlite-core';

import { openNodeSqlite, openTestCalendar } from '../../tests/support/node-sqlite';

const aJob = (id: string, name = 'Oak House'): NewRow<'job'> => ({
  id,
  name,
  colour: '#0f5257',
  nation: 'england',
  hours: 'fixed',
  payOptions: {},
  position: 0,
});
const aShift = (id: string, jobId: string, date = '2027-01-10'): NewRow<'shift'> => ({
  id,
  jobId,
  date,
  status: 'planned',
  origin: 'manual',
  segments: [{ kind: 'work', start: '14:00', end: '22:00', unpaidBreakMinutes: 30 }],
  userEdited: true,
});
function setUp() {
  const sql = openTestCalendar();
  let clock = 1_000;
  const store = createStore({ sql, now: () => ++clock });
  /** Everything except when it was last changed, which undo is meant to move on. */
  const state = () =>
    Object.entries(readContents(sql).tables)
      .filter(([table]) => table !== 'deleted_row')
      .map(([table, { columns, rows }]) => [
        table,
        rows.map((row) => row.filter((_, i) => columns[i] !== 'updated_at')),
      ]);
  return { sql, store, state };
}

describe('tables', () => {
  it('match the types the app uses', () => {
    const sql = openTestCalendar();
    for (const table of userTableNames) {
      const real = sql.getAllSync<{ name: string; type: string; notnull: number; pk: number }>(
        `PRAGMA table_info(${table})`,
      );
      const config = getTableConfig(userTables[table]);
      expect([table, real.map((c) => [c.name, c.type.toLowerCase(), c.notnull, c.pk])]).toEqual([
        table,
        config.columns.map((c) => [c.name, c.getSQLType(), Number(c.notNull), Number(c.primary)]),
      ]);
      const links = sql
        .getAllSync<{ from: string; table: string; on_delete: string }>(
          `PRAGMA foreign_key_list(${table})`,
        )
        .map((link) => [link.from, link.table, link.on_delete.toLowerCase()]);
      const expected = config.foreignKeys.map((key) => {
        const { columns, foreignTable } = key.reference();
        return [columns[0]!.name, getTableConfig(foreignTable).name, key.onDelete];
      });
      expect(links.sort()).toEqual(expected.sort());
    }
  });

  it('come after the tables they point to, so a backup loads in order', () => {
    userTableNames.forEach((table, position) => {
      for (const key of getTableConfig(userTables[table]).foreignKeys) {
        const parent = getTableConfig(key.reference().foreignTable).name as UserTable;
        expect(userTableNames.indexOf(parent)).toBeLessThan(position);
      }
    });
  });

  it.each([
    ['a date that does not exist', { date: '2027-02-30' }],
    ['a date in another order', { date: '30/01/2027' }],
    ['a made-up status', { status: 'maybe' }],
    ['a job that does not exist', { jobId: 'missing' }],
  ])('refuse %s', (_, wrong) => {
    const { store } = setUp();
    store.change('a', () => store.save('job', aJob('j')));
    const row = { ...aShift('s', 'j'), ...wrong } as NewRow<'shift'>;
    expect(() => store.change('b', () => store.save('shift', row))).toThrow();
    expect(store.shiftsBetween('2000-01-01', '2100-01-01')).toEqual([]);
  });
});

describe('migrate', () => {
  it('asks for a copy before changing anything, and only then', () => {
    const sql = openNodeSqlite();
    const copies: number[] = [];
    const beforeChange = (from: number) => copies.push(from);
    migrate(sql, { beforeChange });
    migrate(sql, { beforeChange });
    expect(copies).toEqual([0]);
    expect(versionOf(sql)).toBe(latestVersion);
  });

  it('changes nothing if the copy cannot be taken', () => {
    const sql = openNodeSqlite();
    const full = () => {
      throw new Error('full');
    };
    expect(() => migrate(sql, { beforeChange: full })).toThrow('full');
    expect(versionOf(sql)).toBe(0);
    expect(sql.getAllSync('SELECT name FROM sqlite_master')).toEqual([]);
  });

  it('refuses data from a newer version of the app, and leaves it alone', () => {
    const sql = openTestCalendar();
    sql.execSync(`PRAGMA user_version = ${latestVersion + 1}`);
    expect(() => migrate(sql)).toThrow(NewerVersionError);
    expect(versionOf(sql)).toBe(latestVersion + 1);
  });
});

describe('store', () => {
  it('saves a shift and reads it back with its parts', () => {
    const { store } = setUp();
    store.change('add', () => {
      store.save('job', aJob('j'));
      store.save('shift', { ...aShift('s', 'j'), note: 'Bring keys' });
    });
    expect(store.get('shift', 's')).toMatchObject({ ...aShift('s', 'j'), note: 'Bring keys' });
    expect(store.shiftsBetween('2027-01-10', '2027-01-10')).toHaveLength(1);
    expect(store.shiftsBetween('2027-01-11', '2027-02-10')).toHaveLength(0);
    expect(store.jobs().map((j) => j.name)).toEqual(['Oak House']);
  });

  it('empties a field that is left out when a row is saved again', () => {
    const { store } = setUp();
    store.change('add', () => {
      store.save('job', aJob('j'));
      store.save('shift', { ...aShift('s', 'j'), note: 'Bring keys' });
      store.save('shift', aShift('s', 'j'));
    });
    expect(store.get('shift', 's')?.note).toBeNull();
  });

  it('refuses a break longer than the shift, in a shift or a shift type', () => {
    const { store } = setUp();
    const segments = [
      { kind: 'work' as const, start: '09:00', end: '10:00', unpaidBreakMinutes: 90 },
    ];
    store.change('add', () => store.save('job', aJob('j')));
    const save = (actual: boolean) => () =>
      store.change('add', () =>
        store.save('shift', {
          ...aShift('s', 'j'),
          ...(actual ? { actualSegments: segments } : { segments }),
        }),
      );
    expect(save(false)).toThrow(RangeError);
    expect(save(true)).toThrow(RangeError);
    const type = { id: 't', name: 'L', shortCode: 'L', colour: '#000', position: 0, hidden: false };
    expect(() =>
      store.change('add', () => store.save('shift_type', { ...type, segments })),
    ).toThrow(RangeError);
  });

  it('checks times against the date when the clocks change', () => {
    const { store } = setUp();
    store.change('add', () => store.save('job', aJob('j')));
    const save = (date: string, start: string, end: string) => () =>
      store.change('add', () =>
        store.save('shift', {
          ...aShift('s', 'j', date),
          segments: [{ kind: 'work', start, end }],
        }),
      );
    // The clocks go from 01:00 to 02:00 that night, so this shift would end as it starts.
    expect(save('2027-01-10', '01:00', '02:00')).not.toThrow();
    expect(save('2027-03-28', '01:00', '02:00')).toThrow(RangeError);
  });

  it('refuses to save anything that could not be undone', () => {
    const { store } = setUp();
    expect(() => store.save('job', aJob('j'))).toThrow('store.change');
    expect(() => store.remove('job', 'j')).toThrow('store.change');
  });
});

describe('undo', () => {
  it('undoes everything in one step, and says which step is next', () => {
    const { store, state } = setUp();
    const empty = state();
    store.change('firstShift', () => {
      store.save('job', aJob('j'));
      store.save('shift', aShift('s', 'j'));
    });
    const full = state();
    expect(store.nextUndo()?.label).toBe('firstShift');
    expect(store.undo()?.label).toBe('firstShift');
    expect(state()).toEqual(empty);
    expect(store.nextUndo()).toBeNull();
    expect(store.nextRedo()?.label).toBe('firstShift');
    store.redo();
    expect(state()).toEqual(full);
  });

  it('brings back a deleted job with all its shifts', () => {
    const { store, state } = setUp();
    store.change('add', () => {
      store.save('job', aJob('j'));
      for (let day = 10; day < 30; day++)
        store.save('shift', aShift(`${day}`, 'j', `2027-01-${day}`));
    });
    const before = state();
    store.change('deleteJob', () => store.remove('job', 'j'));
    expect(store.shiftsBetween('2027-01-01', '2027-02-01')).toEqual([]);
    store.undo();
    expect(state()).toEqual(before);
  });

  it('saves nothing at all when a step fails half way', () => {
    const { store, state } = setUp();
    const before = state();
    expect(() =>
      store.change('add', () => {
        store.save('job', aJob('j'));
        throw new Error('stopped');
      }),
    ).toThrow('stopped');
    expect(state()).toEqual(before);
    expect(store.nextUndo()).toBeNull();
  });

  it('forgets what was undone once something new is done', () => {
    const { store } = setUp();
    store.change('one', () => store.save('job', aJob('a')));
    store.undo();
    store.change('two', () => store.save('job', aJob('b')));
    expect(store.nextRedo()).toBeNull();
    expect(store.redo()).toBeNull();
  });

  it('ignores a step that changed nothing, and treats a step inside a step as one', () => {
    const { store } = setUp();
    store.change('nothing', () => undefined);
    expect(store.nextUndo()).toBeNull();
    store.change('outer', () => store.change('inner', () => store.save('job', aJob('a'))));
    expect(store.nextUndo()?.label).toBe('outer');
    store.undo();
    expect(store.nextUndo()).toBeNull();
  });

  it('cannot run in the middle of a step', () => {
    const { store } = setUp();
    store.change('one', () => store.save('job', aJob('a')));
    expect(() => store.change('two', () => store.undo())).toThrow('middle');
  });

  it(`keeps the last ${UNDO_LIMIT} steps`, () => {
    const { store } = setUp();
    for (let i = 0; i < UNDO_LIMIT + 5; i++) {
      store.change('add', () => store.save('job', aJob('a', `Name ${i}`)));
    }
    let steps = 0;
    while (store.undo()) steps++;
    expect(steps).toBe(UNDO_LIMIT);
    expect(store.get('job', 'a')?.name).toBe('Name 4');
  });

  it('counts as a new change even if the clock has gone back', () => {
    const sql = openTestCalendar();
    let clock = 5_000;
    const store = createStore({ sql, now: () => clock });
    store.change('one', () => store.save('job', aJob('a')));
    clock = 10;
    store.change('two', () => store.save('job', aJob('a', 'New')));
    expect(store.get('job', 'a')?.updatedAt).toBe(5_001);
    store.undo();
    expect(changeMark(sql)).toBe(5_002);
  });

  it('always gets back to exactly where it started, and forward again', () => {
    const id = fc.integer({ min: 0, max: 3 });
    const action = fc.record({
      kind: fc.constantFrom('job', 'type', 'shift', 'dropJob', 'dropType', 'dropShift'),
      a: id,
      b: id,
      text: fc.string({ unit: 'binary' }),
    });
    fc.assert(
      fc.property(fc.array(fc.array(action, { maxLength: 4 }), { maxLength: 12 }), (steps) => {
        const { store, state } = setUp();
        const history = [JSON.stringify(state())];
        for (const actions of steps) {
          store.change('step', () => {
            for (const { kind, a, b, text } of actions) {
              const jobId = `j${b}`;
              if (kind === 'job') store.save('job', aJob(`j${a}`, text));
              if (kind === 'dropJob') store.remove('job', `j${a}`);
              if (kind === 'dropType') store.remove('shift_type', `t${a}`);
              if (kind === 'dropShift') store.remove('shift', `s${a}`);
              const job = store.get('job', jobId);
              if (!job) continue;
              const look = {
                colour: text,
                position: a,
                hidden: false,
                name: text,
                shortCode: text,
              };
              if (kind === 'type') {
                store.save('shift_type', {
                  id: `t${a}`,
                  jobId,
                  ...look,
                  segments: aShift('', '').segments,
                });
              }
              if (kind === 'shift') {
                const shiftTypeId = store.get('shift_type', `t${a}`) ? `t${a}` : null;
                store.save('shift', { ...aShift(`s${a}`, jobId), shiftTypeId, note: text });
              }
            }
          });
          const now = JSON.stringify(state());
          if (now !== history.at(-1) || store.nextUndo()) history.push(now);
        }
        const last = JSON.stringify(state());
        while (store.undo());
        expect(JSON.stringify(state())).toBe(history[0]);
        while (store.redo());
        expect(JSON.stringify(state())).toBe(last);
      }),
      { numRuns: 60 },
    );
  });
});

describe('the history of a shift', () => {
  it('keeps when it was added and what it was before each change', () => {
    const { store } = setUp();
    store.change('add', () => {
      store.save('job', aJob('j'));
      store.save('shift', aShift('s', 'j'));
    });
    const added = store.get('shift', 's')!;
    expect(added.createdAt).toBe(added.updatedAt);
    expect(added.history).toEqual([]);
    store.change('note', () => store.save('shift', { ...aShift('s', 'j'), note: 'Keys' }));
    expect(store.get('shift', 's')!.history).toEqual([]);
    store.change('move', () => store.save('shift', aShift('s', 'j', '2027-01-12')));
    store.change('cancel', () =>
      store.save('shift', { ...aShift('s', 'j', '2027-01-12'), status: 'cancelled' }),
    );
    const { createdAt, updatedAt, history } = store.get('shift', 's')!;
    expect(createdAt).toBe(added.createdAt);
    expect(history).toEqual([
      { at: expect.any(Number), date: '2027-01-10', status: 'planned', segments: added.segments },
      { at: updatedAt, date: '2027-01-12', status: 'planned', segments: added.segments },
    ]);
    store.undo();
    expect(store.get('shift', 's')!.history).toHaveLength(1);
  });
});

it('can save something that undo leaves alone', () => {
  const { store } = setUp();
  store.change('add', () => store.save('job', aJob('j')));
  store.change('edit', () => store.save('job', aJob('j', 'Elm')));
  store.undo();
  store.quietly(() => store.save('shift', aShift('s', 'j')));
  expect(store.get('shift', 's')).toBeDefined();
  expect([store.nextUndo()?.label, store.nextRedo()?.label]).toEqual(['add', 'edit']);
  expect(() =>
    store.quietly(() => {
      store.save('job', aJob('k'));
      throw new Error('no');
    }),
  ).toThrow('no');
  expect(store.jobs()).toHaveLength(1);
});

it('tells the screens after every change, undo and redo, but not after a failure', () => {
  const { store } = setUp();
  const heard = jest.fn();
  const stop = store.subscribe(heard);
  const start = store.version();
  store.change('add', () => store.save('job', aJob('j')));
  expect(heard).toHaveBeenCalledTimes(1);
  expect(store.version()).not.toBe(start);
  store.undo();
  store.redo();
  expect(heard).toHaveBeenCalledTimes(3);
  expect(() =>
    store.change('bad', () => {
      throw new Error('no');
    }),
  ).toThrow('no');
  stop();
  store.undo();
  expect(heard).toHaveBeenCalledTimes(3);
});

it('finds appointments that cover any of the days, settings, pictures and matching shifts', () => {
  const { store } = setUp();
  const event = {
    title: 'Holiday',
    startDate: '2027-01-08',
    endDate: '2027-01-12',
    colour: '#000',
  };
  store.change('add', () => {
    store.save('job', aJob('j', 'Oak 100%'));
    store.save('job', aJob('k', 'Elm'));
    store.save('shift', { ...aShift('s', 'j'), note: 'Bring the keys' });
    store.save('shift', aShift('t', 'k', '2027-02-01'));
    store.save('appointment', { id: 'a', ...event });
    store.save('attachment', { id: 'p', shiftId: 's', file: 'p.jpg', addedAt: 1 });
    store.saveSetting('weekStart', 6);
  });
  expect(store.appointmentsBetween('2027-01-12', '2027-01-20')).toHaveLength(1);
  expect(store.appointmentsBetween('2027-01-13', '2027-01-20')).toHaveLength(0);
  expect(store.pictures('s').map((picture) => picture.file)).toEqual(['p.jpg']);
  expect(store.setting('weekStart', 0)).toBe(6);
  expect(store.setting('unknown', 'x')).toBe('x');
  const found = (text: string) => store.search(text).map((row) => row.id);
  expect(found('KEYS')).toEqual(['s']);
  expect(found('elm')).toEqual(['t']);
  expect(found('100%')).toEqual(['s']);
  expect(found('0%1')).toEqual([]);
  expect(found('  ')).toEqual([]);
});
