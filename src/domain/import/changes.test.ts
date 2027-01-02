import { readCell } from './cells';
import { type ExistingShift, compareRota, movesIn } from './changes';
import { type KnownType, type Meanings, questionsFor } from './meanings';
import { readMyKit } from './my-kit';
import type { FoundDay } from './table';

const type = (id: string, shortCode: string, start: string, end: string, more = {}): KnownType => ({
  ...{ id, name: id, shortCode, hidden: false, status: 'planned' },
  segments: [{ kind: 'work', start, end }],
  ...more,
});
const types: KnownType[] = [
  type('Early', 'E', '07:00', '14:30'),
  type('Late', 'L', '14:00', '22:00'),
  type('Waking night', 'N', '21:00', '07:00', {
    segments: [{ kind: 'waking_night', start: '21:00', end: '07:00' }],
  }),
  type('Annual leave', 'AL', '09:00', '17:00', { status: 'leave' }),
  type('Old', 'O1', '10:00', '12:00', { hidden: true }),
  type('Late, sleep, early', 'LSE', '14:00', '14:30', {
    segments: [
      { kind: 'work', start: '14:00', end: '22:30' },
      { kind: 'sleep_in', start: '22:30', end: '07:00' },
      { kind: 'work', start: '07:00', end: '14:30' },
    ],
  }),
];
/** Days from 4 January, one box each. */
const rota = (...texts: string[]): FoundDay[] =>
  texts.map((text, i) => ({
    date: `2027-01-${String(4 + i).padStart(2, '0')}`,
    text,
    cell: readCell(text),
  }));
const shift = (day: number, typeId: string, more: Partial<ExistingShift> = {}): ExistingShift => ({
  ...{ id: `${day}-${typeId}`, date: `2027-01-${String(day).padStart(2, '0')}`, status: 'planned' },
  edited: false,
  ...{ shiftTypeId: typeId, segments: types.find(({ id }) => id === typeId)?.segments ?? [] },
  ...more,
});
const known = (days: FoundDay[], extra: Meanings = {}): Meanings =>
  Object.fromEntries(
    questionsFor(days, types, extra).flatMap(({ key, meaning }) =>
      meaning ? [[key, meaning]] : [],
    ),
  );

describe('what the codes mean', () => {
  const ask = (texts: string[], remembered?: Meanings) =>
    Object.fromEntries(
      questionsFor(rota(...texts), types, remembered).map(({ key, meaning }) => [key, meaning]),
    );
  test('uses your own codes, names and times', () => {
    expect(ask(['E', 'early', '07:00-14:30', 'OFF', '', 'E'])).toEqual({
      ...{ E: { kind: 'type', id: 'Early' }, EARLY: { kind: 'type', id: 'Early' } },
      '07:00-14:30': { kind: 'type', id: 'Early' },
    });
  });
  test('asks about a code it does not know, a hidden one, and overnight times', () => {
    expect(ask(['TR', 'O1', '22:00-07:00', '08:00-16:00'])).toEqual({
      ...{ TR: null, O1: null, '22:00-07:00': null },
      '08:00-16:00': { kind: 'times', as: 'work' },
    });
  });
  test('asks when times could be read in two ways, unless they match a shift type', () => {
    expect(ask(['2.00-10.00', '7.00-2.30', '7.00-16.00'])).toEqual({
      '02:00-10:00': null,
      '07:00-14:30': { kind: 'type', id: 'Early' },
      '07:00-16:00': { kind: 'times', as: 'work' },
    });
  });
  test('remembers, unless the shift type has gone', () => {
    const before: Meanings = {
      TR: { kind: 'skip' },
      X1: { kind: 'type', id: 'Deleted' },
      E: { kind: 'type', id: 'Late' },
    };
    expect(ask(['TR', 'X1', 'E'], before)).toEqual({ ...before, X1: null });
  });
  test('asks when two shift types fit', () => {
    const two = [...types, type('Early 2', 'E', '07:00', '14:30')];
    const asked = (text: string) => questionsFor(rota(text), two)[0]!.meaning;
    expect(asked('E')).toBeNull();
    expect(asked('07:00-14:30')).toBeNull();
    expect(asked('07:00-14:30 Early 2')).toEqual({ kind: 'type', id: 'Early 2' });
  });
  test('asks about a split shift that goes past midnight', () => {
    expect(ask(['07:00-11:00 15:00-20:00', '15:00-20:00 22:00-07:00'])).toEqual({
      '07:00-11:00,15:00-20:00': { kind: 'times', as: 'work' },
      '15:00-20:00,22:00-07:00': null,
    });
  });
  test('says which days each is on', () => {
    expect(questionsFor(rota('E', 'L', 'E'), types)[0]!.dates).toEqual([
      '2027-01-04',
      '2027-01-06',
    ]);
  });
});

describe('what changed', () => {
  const compare = (days: FoundDay[], existing: ExistingShift[], extra: Meanings = {}) =>
    compareRota(days, { types, existing, meanings: known(days, extra) });
  const shown = (result: ReturnType<typeof compare>) =>
    result.changes.map((change) => {
      const what =
        change.kind === 'remove'
          ? `${change.shiftId}${change.sure ? '' : '?'}`
          : (change.wanted.typeId ??
            change.wanted.segments.map(({ start, end }) => `${start}-${end}`).join('+'));
      return `${change.date.slice(8)} ${change.kind} ${what}`;
    });

  test('adds, changes and takes away', () => {
    const result = compare(rota('E', 'L', 'OFF', '', 'N'), [
      shift(4, 'Early'),
      shift(5, 'Early'),
      shift(6, 'Late'),
      shift(7, 'Late'),
    ]);
    expect(shown(result)).toEqual([
      '05 change Late',
      '06 remove 6-Late',
      '07 remove 7-Late?',
      '08 add Waking night',
    ]);
    expect(result.same).toBe(1);
  });
  test('the same rota again changes nothing', () => {
    const days = rota('E', '08:00-16:00', 'LSE', 'AL', '07:00-11:00 15:00-20:00');
    const first = compare(days, []);
    expect(shown(first)).toEqual([
      '04 add Early',
      '05 add 08:00-16:00',
      '06 add Late, sleep, early',
      '07 add Annual leave',
      '08 add 07:00-11:00+15:00-20:00',
    ]);
    const made = first.changes.flatMap((change, i): ExistingShift[] =>
      change.kind === 'remove'
        ? []
        : [
            {
              id: String(i),
              date: change.date,
              status: change.wanted.status,
              shiftTypeId: change.wanted.typeId,
              segments: change.wanted.segments,
              edited: false,
            },
          ],
    );
    expect(compare(days, made)).toMatchObject({ changes: [], same: 5, kept: [], unread: [] });
  });
  test('keeps the times on the rota when they differ from the shift type', () => {
    const { changes } = compare(rota('08:00-15:00 E'), [shift(4, 'Early')]);
    expect(changes).toMatchObject([
      {
        kind: 'change',
        wanted: { typeId: 'Early', segments: [{ kind: 'work', start: '08:00', end: '15:00' }] },
      },
    ]);
  });
  test('the afternoon, when that is what the shift type says', () => {
    const days = rota('2.00-10.00');
    const meanings: Meanings = { '02:00-10:00': { kind: 'type', id: 'Late' } };
    const { changes } = compareRota(days, { meanings, types, existing: [] });
    expect(changes).toMatchObject([{ wanted: { segments: [{ start: '14:00', end: '22:00' }] } }]);
  });
  test('says when a change would replace something you did yourself', () => {
    const days = rota('E', 'E', 'OFF', 'E');
    const existing = [
      ...[shift(4, 'Late', { edited: true }), shift(5, 'Late'), shift(6, 'Late', { edited: true })],
      shift(7, 'Early', { edited: true, status: 'cancelled' }),
    ];
    const { changes } = compareRota(days, { meanings: known(days), types, existing });
    expect(changes.map(({ kind, edited }) => [kind, edited])).toEqual([
      ...[
        ['change', true],
        ['change', false],
        ['remove', true],
        ['add', true],
      ],
    ]);
  });
  test('a split shift on the rota keeps its type, and the sort of work', () => {
    const { changes } = compare(rota('20:00-23:00 01:00-07:00 N'), []);
    expect(changes).toMatchObject([
      {
        wanted: {
          typeId: 'Waking night',
          segments: [
            { kind: 'waking_night', start: '20:00', end: '23:00' },
            { kind: 'waking_night', start: '01:00', end: '07:00' },
          ],
        },
      },
    ]);
  });
  test('says which boxes cannot be a shift, and leaves those days alone', () => {
    // Overlapping times, and a code given an answer that needs times.
    const result = compare(rota('07:00-15:00 14:00-20:00', 'TR', 'ZZ'), [shift(5, 'Early')], {
      ...{ '07:00-15:00,14:00-20:00': { kind: 'times', as: 'work' } },
      ...{ TR: { kind: 'times', as: 'training' }, ZZ: { kind: 'type', id: 'Gone' } },
    });
    expect(result.changes).toEqual([]);
    expect(result.unread.map(({ text }) => text)).toEqual(['07:00-15:00 14:00-20:00', 'TR']);
  });
  test('a code that means a day off, and a new shift type', () => {
    const training = {
      ...{ name: 'Training', shortCode: 'TR', colour: '#0f5257' },
      segments: [{ kind: 'training' as const, start: '09:00', end: '17:00' }],
    };
    const result = compare(rota('NB', 'TR'), [shift(4, 'Early')], {
      ...{ NB: { kind: 'off' }, TR: { kind: 'new', type: training } },
    });
    expect(result.changes).toMatchObject([
      { kind: 'remove', shiftId: '4-Early', sure: true },
      { kind: 'add', wanted: { typeId: null, newType: training, status: 'planned' } },
    ]);
  });
  test('leaves your own record of a day alone', () => {
    const existing = [
      shift(4, 'Early', { status: 'sick' }),
      shift(5, 'Early', { status: 'worked' }),
      shift(6, 'Early', { status: 'worked' }),
    ];
    expect(compare(rota('L', 'OFF', 'E'), existing)).toMatchObject({
      changes: [],
      same: 1,
      kept: ['2027-01-04'],
    });
  });
  test('says when a shift has moved to another day', () => {
    const existing = [shift(4, 'Early'), shift(5, 'Late'), shift(7, 'Late')];
    const { changes } = compare(rota('OFF', 'OFF', 'L', 'OFF', 'N'), existing);
    expect([...movesIn(changes, existing)]).toEqual([['5-Late', '2027-01-06']]);
  });
  test('writing that could not be read is never taken for a day off', () => {
    expect(compare(rota('?'), [shift(4, 'Early')])).toMatchObject({
      ...{ changes: [], unread: [{ date: '2027-01-04', text: '' }] },
    });
  });
  test('puts a cancelled shift back instead of making another', () => {
    const { changes } = compare(rota('E'), [shift(4, 'Early', { status: 'cancelled' })]);
    expect(changes).toMatchObject([{ kind: 'add', shiftId: '4-Early' }]);
  });
  test('leaves days alone when told to, or when it has no answer', () => {
    const result = compare(rota('TR', 'ZZ'), [shift(4, 'Early'), shift(5, 'Early')], {
      TR: { kind: 'skip' },
    });
    expect(result.changes).toEqual([]);
  });
  test('two shifts on one day', () => {
    const days = [...rota('E'), ...rota('N')];
    expect(shown(compare(days, [shift(4, 'Waking night')]))).toEqual(['04 add Early']);
  });
  test('leave on the rota replaces a planned shift', () => {
    expect(shown(compare(rota('AL'), [shift(4, 'Early')]))).toEqual(['04 change Annual leave']);
  });
});

describe('a My Kit backup', () => {
  const kit = (rotaData: unknown, more = {}) =>
    JSON.stringify({
      kind: 'sck-my-kit',
      version: 1,
      data: { sck_rota_v1: JSON.stringify(rotaData), sck_cpd_v1: 'private' },
      ...more,
    });
  const kitType = (
    id: string,
    name: string,
    code: string,
    start: string,
    end: string,
    brk = 0,
  ) => ({ id, name, code, start, end, brk, colour: 'green' });
  const early = kitType('early', 'Early', 'E', '07:00', '15:00', 30);
  const sleep = kitType('sleep', 'Sleep-in', 'S', '22:00', '07:00');
  const on = (date: string, { id, ...rest }: typeof early, note = '') => ({
    id: date,
    type: id,
    date,
    note,
    src: 'pattern',
    ...rest,
  });
  const good = {
    ...{ v: 1, types: [early, sleep], auto: 'p1' },
    patterns: [
      { id: 'p1', name: 'Two weeks', start: '2027-01-04', days: ['early', '', 'sleep', 'gone'] },
    ],
    shifts: [on('2027-01-06', sleep), on('2027-01-04', early, 'Bring keys')],
  };
  test('brings over the shifts, their types and the pattern', () => {
    const found = readMyKit(kit(good))!;
    expect(found.rota).toMatchObject({ first: '2027-01-04', last: '2027-01-06', sure: true });
    expect(found.rota.people[0]!.days[0]).toMatchObject({ date: '2027-01-04', note: 'Bring keys' });
    expect(Object.values(found.meanings)).toMatchObject([
      {
        kind: 'new',
        type: {
          name: 'Early',
          shortCode: 'E',
          segments: [{ kind: 'work', unpaidBreakMinutes: 30 }],
        },
      },
      {
        kind: 'new',
        type: {
          name: 'Sleep-in',
          shortCode: 'S',
          segments: [{ kind: 'sleep_in', start: '22:00', end: '07:00' }],
        },
      },
    ]);
    expect(found.pattern).toEqual({
      name: 'Two weeks',
      anchor: '2027-01-04',
      cycle: ['07:00-15:00 EARLY', null, '22:00-07:00 SLEEP-IN', null],
    });
  });
  test('leaves out anything that is not right', () => {
    const odd = [
      { ...on('2027-02-30', early) },
      { ...on('2027-01-05', early), start: '25:00' },
      null,
      'x',
      { ...on('2027-01-07', early), name: '<b>'.repeat(40) },
    ];
    const found = readMyKit(kit({ ...good, shifts: odd, auto: '' }))!;
    expect(found.rota.people[0]!.days.map(({ date }) => date)).toEqual(['2027-01-07']);
    expect(found.rota.people[0]!.days[0]!.text).toHaveLength(40);
    expect(found.pattern).toBeNull();
  });
  test('something else', () => {
    for (const text of [
      '',
      '{}',
      'null',
      '[]',
      '{"kind":"sck-my-kit"}',
      kit(good, { kind: 'other' }),
      kit(null),
      kit({ shifts: {} }),
    ])
      expect(readMyKit(text)).toBeNull();
  });
});
