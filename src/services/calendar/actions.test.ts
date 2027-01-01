import { createStore, type NewRow } from '@/db/store';
import { starterTypeId, starters } from '@/domain/calendar/starter';
import { createActions } from '@/services/calendar/actions';

import { openTestCalendar } from '../../../tests/support/node-sqlite';

function setUp() {
  let clock = 0;
  let id = 0;
  const store = createStore({ sql: openTestCalendar(), now: () => ++clock });
  const actions = createActions(store, () => `id-${++id}`);
  const job: NewRow<'job'> = {
    ...{ id: 'j', name: 'Oak House', colour: '#000', nation: 'england', hours: 'fixed' },
    ...{ payOptions: {}, position: 0 },
  };
  store.change('add', () => store.save('job', job));
  actions.addStarters(starters, (starter) => ({ name: starter.id, code: starter.id[0]! }));
  const type = (name: (typeof starters)[number]['id']) =>
    store.get('shift_type', starterTypeId(name))!;
  const on = (date: string) =>
    store.shiftsBetween(date, date).map((shift) => [shift.shiftTypeId, shift.status]);
  return { store, actions, type, on };
}
const DAY = '2027-01-10';

it('paints a shift with one tap, takes it away with another, and allows several in a day', () => {
  const { actions, type, on, store } = setUp();
  actions.paint(type('early'), 'j', DAY);
  actions.paint(type('supervision'), 'j', DAY);
  expect(on(DAY)).toHaveLength(2);
  actions.paint(type('early'), 'j', DAY);
  expect(on(DAY)).toEqual([['starter-supervision', 'planned']]);
  store.undo();
  expect(on(DAY)).toHaveLength(2);
});

it('marks the planned shift when leave is painted over it, and puts it back', () => {
  const { actions, type, on } = setUp();
  actions.paint(type('late'), 'j', DAY);
  actions.paint(type('annual_leave'), 'j', DAY);
  expect(on(DAY)).toEqual([['starter-late', 'leave']]);
  actions.paint(type('annual_leave'), 'j', DAY);
  expect(on(DAY)).toEqual([['starter-late', 'planned']]);
  actions.paint(type('sick'), 'j', '2027-01-11');
  expect(on('2027-01-11')).toEqual([['starter-sick', 'sick']]);
  actions.paint(type('sick'), 'j', '2027-01-11');
  expect(on('2027-01-11')).toEqual([]);
});

it('cancels a shift from a pattern instead of deleting it, so the pattern leaves it alone', () => {
  const { actions, type, store } = setUp();
  actions.paint(type('late'), 'j', DAY);
  const [shift] = store.shiftsBetween(DAY, DAY);
  store.change('pattern', () => {
    store.save('pattern', { id: 'p', jobId: 'j', name: 'Main' });
    store.save('pattern_version', {
      ...{ id: 'v', patternId: 'p', effectiveFrom: DAY, anchor: DAY, cycle: [] },
    });
    store.save('shift', { ...shift!, patternVersionId: 'v', userEdited: false });
  });
  actions.rubOut([DAY]);
  expect(store.shiftsBetween(DAY, DAY)).toMatchObject([{ status: 'cancelled', userEdited: true }]);
});

it('copies a week without notes, leave or cancelled shifts, as one step', () => {
  const { actions, type, on, store } = setUp();
  actions.paint(type('early'), 'j', '2027-01-04');
  actions.paint(type('late'), 'j', DAY);
  actions.paint(type('sick'), 'j', '2027-01-06');
  store.change('note', () =>
    store.shiftsBetween(DAY, DAY).forEach((s) => store.save('shift', { ...s, note: 'Keys' })),
  );
  expect(actions.copyDays('2027-01-04', 7, '2027-02-01')).toBe(2);
  expect(on('2027-02-01')).toEqual([['starter-early', 'planned']]);
  expect(store.shiftsBetween('2027-02-07', '2027-02-07')).toMatchObject([{ note: null }]);
  store.undo();
  expect(store.shiftsBetween('2027-02-01', '2027-02-28')).toEqual([]);
});

it('changes many shifts at once', () => {
  const { actions, type, on, store } = setUp();
  [DAY, '2027-01-11'].forEach((date) => actions.paint(type('early'), 'j', date));
  const both = store.shiftsBetween(DAY, '2027-01-11');
  actions.setType(both, type('waking_night'));
  expect(store.shiftsBetween(DAY, DAY)[0]!.segments[0]!.kind).toBe('waking_night');
  actions.setStatus(store.shiftsBetween(DAY, '2027-01-11'), 'swapped');
  expect(on(DAY)).toEqual([['starter-waking_night', 'swapped']]);
  store.undo();
  store.undo();
  expect(on(DAY)).toEqual([['starter-early', 'planned']]);
});
