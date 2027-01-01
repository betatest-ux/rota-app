import { createStore, type NewRow } from '@/db/store';
import { dateOf, dayNumber } from '@/domain/calendar/grid';
import { starterTypeId, starters } from '@/domain/calendar/starter';
import { createActions } from '@/services/calendar/actions';
import { AHEAD, createPatterns } from '@/services/calendar/patterns';

import { openTestCalendar } from '../../../tests/support/node-sqlite';

const TODAY = '2027-03-10';
const after = (days: number) => dateOf(dayNumber(TODAY) + days);

function setUp() {
  let id = 0;
  const clock = { now: Date.parse(`${TODAY}T10:00:00Z`) };
  const store = createStore({ sql: openTestCalendar(), now: () => ++clock.now });
  const newId = () => `id-${++id}`;
  const keepCopy = jest.fn();
  const actions = createActions(store, newId);
  const patterns = createPatterns({ store, newId, keepCopy, now: () => clock.now });
  store.change('add', () => {
    for (const job of ['j', 'k']) {
      store.save('job', {
        ...{ id: job, name: job, colour: '#000000', nation: 'england', hours: 'fixed' },
        ...{ payOptions: {}, position: 0 },
      });
    }
  });
  actions.addStarters(starters, ({ id: name }) => ({ name, code: name.slice(0, 2) }));
  const type = (name: (typeof starters)[number]['id']) =>
    store.get('shift_type', starterTypeId(name))!;
  const early = starterTypeId('early');
  const late = starterTypeId('late');
  const twoOnTwoOff = {
    ...{ patternId: null, jobId: 'j', name: 'Two on, two off', anchor: TODAY, from: TODAY },
    cycle: [early, early, null, null],
  };
  const on = (date: string) =>
    store.shiftsBetween(date, date).map((shift) => [shift.shiftTypeId, shift.status]);
  const all = () => store.shiftsBetween('2026-01-01', '2035-01-01');
  return { store, actions, patterns, type, early, late, twoOnTwoOff, on, all, keepCopy, clock };
}

it('previews a new pattern without saving, then fills two years', () => {
  const { patterns, twoOnTwoOff, all, on, early, keepCopy, store } = setUp();
  const preview = patterns.preview(twoOnTwoOff);
  expect(patterns.show(preview, TODAY, after(3))).toEqual([
    { date: TODAY, shiftTypeId: early, jobId: 'j', status: 'planned', isNew: true },
    { date: after(1), shiftTypeId: early, jobId: 'j', status: 'planned', isNew: true },
  ]);
  expect(all()).toEqual([]);
  const id = patterns.apply(twoOnTwoOff);
  expect(keepCopy).toHaveBeenCalledTimes(1);
  expect(all()).toHaveLength(preview.add.length);
  expect(on(TODAY)).toEqual([[early, 'planned']]);
  expect(on(after(2))).toEqual([]);
  expect(all().at(-1)!.date >= after(AHEAD - 4)).toBe(true);
  expect(all()[0]).toMatchObject({
    ...{ id: `${id}:${TODAY}`, origin: 'pattern', userEdited: false, patternDate: TODAY },
  });
  expect(patterns.list()).toMatchObject([{ pattern: { name: 'Two on, two off' }, next: null }]);
  store.undo();
  expect(all()).toEqual([]);
  expect(patterns.list()).toEqual([]);
});

it('changes a pattern from a date, leaving the past and the user’s own changes alone', () => {
  const { patterns, twoOnTwoOff, all, on, early, late, store, actions, type } = setUp();
  const id = patterns.apply(twoOnTwoOff);
  const change = after(8);
  const before = all();
  actions.setStatus(store.shiftsBetween(after(9), after(9)), 'leave');
  const draft = {
    ...{ patternId: id, jobId: 'j', name: 'Two on, two off', anchor: change, from: change },
    cycle: [late, null, null, null],
  };
  const preview = patterns.preview(draft);
  expect(preview.kept.map((row) => row.date)).toEqual([after(9)]);
  expect(patterns.show(preview, after(6), after(13))).toMatchObject([
    { date: change, shiftTypeId: late, isNew: true },
    { date: after(9), shiftTypeId: early, status: 'leave', isNew: false },
    { date: after(12), shiftTypeId: late, isNew: true },
  ]);
  patterns.apply(draft);
  expect(all().filter((shift) => shift.date < change)).toEqual(
    before.filter((shift) => shift.date < change),
  );
  expect(on(after(9))).toEqual([[early, 'leave']]);
  // The same row, which remembers the times it had.
  expect(store.shiftsBetween(change, change)).toMatchObject([
    { id: `${id}:${change}`, shiftTypeId: late, history: [{ segments: type('early').segments }] },
  ]);
  expect(on(after(13))).toEqual([]);
  expect(on(after(12))).toEqual([[late, 'planned']]);
  // Changing it again from an earlier day replaces the change that had not started yet.
  const again = { ...draft, from: after(4), anchor: after(4), cycle: [early] };
  patterns.apply(again);
  expect(store.patternVersions(id).map((version) => version.effectiveFrom)).toEqual([
    TODAY,
    after(4),
  ]);
  expect(on(after(9))).toEqual([[early, 'leave']]);
  expect(patterns.preview(again)).toMatchObject({ add: [], remove: [], replace: [] });
  store.undo();
  store.undo();
  store.undo();
  expect(all()).toEqual(before.map((shift) => ({ ...shift, updatedAt: expect.any(Number) })));
});

it('never changes the past, even if the change is dated in the past', () => {
  const { patterns, twoOnTwoOff, all, late, clock } = setUp();
  const id = patterns.apply(twoOnTwoOff);
  clock.now += 20 * 86_400_000;
  const past = all().filter((shift) => shift.date < after(20));
  patterns.apply({ ...twoOnTwoOff, patternId: id, from: after(3), cycle: [late] });
  expect(all().filter((shift) => shift.date < after(20))).toEqual(past);
});

it('leaves a shift that has already started today alone', () => {
  const { patterns, twoOnTwoOff, on, early, late } = setUp();
  const id = patterns.apply(twoOnTwoOff);
  // It is 10 in the morning, and the early began at 7.
  patterns.apply({ ...twoOnTwoOff, patternId: id, cycle: [late] });
  expect(on(TODAY)).toEqual([[early, 'planned']]);
  expect(on(after(1))).toEqual([[late, 'planned']]);
});

it('a new pattern can start in the past, and goes around shifts already there', () => {
  const { patterns, twoOnTwoOff, on, early, actions, type } = setUp();
  actions.paint(type('early'), 'j', after(-4));
  actions.paint(type('early'), 'k', after(-3));
  actions.paint(type('waking_night'), 'j', after(1));
  actions.paint(type('annual_leave'), 'j', after(4));
  const start = { ...twoOnTwoOff, from: after(-4), anchor: after(-4) };
  const preview = patterns.preview(start);
  expect(preview.taken).toEqual([after(-4), after(4)]);
  patterns.apply(start);
  expect(on(after(-4))).toHaveLength(1);
  expect(on(after(-3))).toHaveLength(2);
  // A night does not overlap the early that day, so both stay.
  expect(on(after(1))).toHaveLength(2);
  expect(on(after(4))).toEqual([['starter-annual_leave', 'leave']]);
  expect(on(after(5))).toEqual([[early, 'planned']]);
});

it('runs several patterns at once', () => {
  const { patterns, twoOnTwoOff, on } = setUp();
  patterns.apply(twoOnTwoOff);
  patterns.apply({ ...twoOnTwoOff, cycle: [starterTypeId('waking_night')], jobId: 'k' });
  expect(on(TODAY)).toHaveLength(2);
  expect(on(after(2))).toHaveLength(1);
  expect(patterns.list()).toHaveLength(2);
});

it('stops a pattern from a date, and keeps the shifts worked before', () => {
  const { patterns, twoOnTwoOff, all, store, clock } = setUp();
  const id = patterns.apply(twoOnTwoOff);
  patterns.stop(id, after(5));
  expect(all().map((shift) => shift.date)).toEqual([TODAY, after(1), after(4)]);
  expect(patterns.list()).toMatchObject([{ next: { effectiveFrom: after(5), cycle: [] } }]);
  clock.now += 5 * 86_400_000;
  expect(patterns.list()).toMatchObject([{ current: null, next: null }]);
  clock.now -= 5 * 86_400_000;
  patterns.fill();
  expect(all()).toHaveLength(3);
  patterns.remove(id);
  expect(patterns.list()).toEqual([]);
  // Nothing worked is lost, but what was still to come goes.
  expect(all().map((shift) => shift.date)).toEqual([TODAY]);
  store.undo();
  expect(all()).toHaveLength(3);
});

it('keeps filling as time passes, without becoming a step to undo', () => {
  const { patterns, twoOnTwoOff, all, store, clock, actions } = setUp();
  const id = patterns.apply(twoOnTwoOff);
  const before = all();
  patterns.fill();
  expect(all()).toEqual(before);
  clock.now += 60 * 86_400_000;
  actions.remove(store.shiftsBetween(after(61), after(61))[0] ?? all().at(-1)!);
  const label = store.nextUndo();
  patterns.fill();
  expect(store.nextUndo()).toEqual(label);
  expect(all().length).toBeGreaterThan(before.length + 20);
  expect(all().at(-1)!.date > after(AHEAD + 55)).toBe(true);
  // Undoing the pattern itself also clears what was filled in since.
  store.undo();
  store.undo();
  expect(store.get('pattern', id)).toBeUndefined();
  patterns.fill();
  expect(all().filter((shift) => shift.date > after(61))).toEqual([]);
});

it('does not run past the end of a job', () => {
  const { patterns, twoOnTwoOff, all, store } = setUp();
  store.change('job', () =>
    store.save('job', { ...(store.get('job', 'j') as NewRow<'job'>), endDate: after(3) }),
  );
  patterns.apply(twoOnTwoOff);
  expect(all()).toHaveLength(2);
});

it('future shifts follow their type when its times change, except ones the user changed', () => {
  const { patterns, twoOnTwoOff, store, actions, type } = setUp();
  patterns.apply(twoOnTwoOff);
  actions.setStatus(store.shiftsBetween(after(1), after(1)), 'sick');
  const segments = [{ kind: 'work' as const, start: '07:30', end: '15:00' }];
  expect(patterns.following(type('early').id)).toBeGreaterThan(300);
  patterns.saveType({ ...type('early'), segments });
  const times = (date: string) => store.shiftsBetween(date, date)[0]!.segments[0]!.start;
  expect([TODAY, after(1), after(4)].map(times)).toEqual(['07:00', '07:00', '07:30']);
  store.undo();
  expect(times(after(4))).toBe('07:00');
});

it('carries on without a shift type that has been deleted', () => {
  const { patterns, twoOnTwoOff, all, store, early, late, clock } = setUp();
  patterns.apply({ ...twoOnTwoOff, cycle: [early, late, null, null] });
  store.change('removeShiftType', () => store.remove('shift_type', late));
  const count = all().length;
  clock.now += 90 * 86_400_000;
  patterns.fill();
  const added = all().slice(count);
  expect(added.length).toBeGreaterThan(10);
  expect(added.every((shift) => shift.shiftTypeId === early)).toBe(true);
});

it('is quick enough to preview while somebody taps', () => {
  const { patterns, twoOnTwoOff } = setUp();
  const id = patterns.apply(twoOnTwoOff);
  const started = performance.now();
  for (let i = 0; i < 10; i++) patterns.preview({ ...twoOnTwoOff, patternId: id, cycle: ['x'] });
  const each = (performance.now() - started) / 10;
  if (process.env.SHOW_TIMES) console.log(`${each.toFixed(1)} ms a preview`);
  expect(each).toBeLessThan(60);
});

it('renaming a pattern changes no shifts', () => {
  const { patterns, twoOnTwoOff, all, store } = setUp();
  const id = patterns.apply(twoOnTwoOff);
  const before = all();
  patterns.apply({ ...twoOnTwoOff, patternId: id, name: 'Main rota', from: after(1) });
  expect(store.patternVersions(id)).toHaveLength(1);
  expect(store.get('pattern', id)!.name).toBe('Main rota');
  expect(all()).toEqual(before);
});
