import { strToU8 } from 'fflate';

import { createStore } from '@/db/store';
import { starters, starterTypeId } from '@/domain/calendar/starter';
import type { Meanings } from '@/domain/import/meanings';

import { openTestCalendar } from '../../../tests/support/node-sqlite';
import { createImporter } from './importer';
import { type Opened, openPasted, openRota } from './open-rota';
import type { PageReader } from './read-page';

const TODAY = '2027-01-01';
const early = starterTypeId('early');
const late = starterTypeId('late');

function setUp() {
  let ids = 0;
  const copies: string[] = [];
  const store = createStore({ sql: openTestCalendar(), now: () => Date.parse(`${TODAY}T12:00Z`) });
  const newId = () => `id-${++ids}`;
  store.change('setUp', () => {
    store.save('job', {
      ...{ id: 'job', name: 'Oak House', colour: '#0f5257', nation: 'england' },
      ...{ hours: 'fixed', payOptions: {} as never, position: 0 },
    });
    starters
      .filter(({ id }) => id === 'early' || id === 'late')
      .forEach(({ id, colour, icon, status, segments }, position) =>
        store.save('shift_type', {
          ...{ id: starterTypeId(id), name: id, shortCode: id[0]!.toUpperCase(), colour, icon },
          ...{ status, segments, position, hidden: false },
        }),
      );
  });
  const importer = createImporter({ store, newId, keepCopy: () => copies.push('copy') });
  const shifts = () =>
    store
      .shiftsBetween('2027-01-01', '2027-12-31')
      .map(({ date, shiftTypeId, status }) => `${date.slice(8)} ${shiftTypeId} ${status}`);
  return { store, importer, copies, shifts };
}
const rotaOf = (opened: Opened) => {
  if ('problem' in opened) throw new Error(opened.problem);
  return opened;
};
const meaningsOf = (questions: { key: string; meaning: Meanings[string] | null }[]) =>
  Object.fromEntries(questions.flatMap(({ key, meaning }) => (meaning ? [[key, meaning]] : [])));

const paper = 'Name\tMon 4\tTue 5\tWed 6\nAmy Example\tE\tL\tTR\nBen\tL\t\tE';

describe('bringing in a rota', () => {
  test('asks once, then remembers the name and the codes', () => {
    const { store, importer, copies, shifts } = setUp();
    const { rota } = rotaOf(openPasted(paper, TODAY));
    expect(importer.whoIs(rota, 'job')).toBeNull();
    const amy = rota.people[0]!;
    const questions = importer.questions(amy, 'job', null);
    expect(questions.map(({ key, meaning }) => [key, meaning?.kind ?? null])).toEqual([
      ...[
        ['E', 'type'],
        ['L', 'type'],
        ['TR', null],
      ],
    ]);
    const meanings: Meanings = { ...meaningsOf(questions), TR: { kind: 'skip' } };
    const { changes } = importer.compare(amy, 'job', meanings);
    importer.apply({ jobId: 'job', changes, meanings, name: amy.name });
    expect(shifts()).toEqual([`04 ${early} planned`, `05 ${late} planned`]);
    expect(copies).toHaveLength(1);

    // The next week's rota, with a letter of the name read wrongly.
    const again = rotaOf(
      openPasted(paper.replace('Amy', 'Arny').replace('\tL\t', '\tE\t'), TODAY),
    ).rota;
    const found = importer.whoIs(again, 'job')!;
    expect(found.name).toBe('Arny Example');
    const known = importer.questions(found, 'job', null);
    expect(known.every(({ meaning }) => meaning !== null)).toBe(true);
    const next = importer.compare(found, 'job', meaningsOf(known));
    expect(next).toMatchObject({ same: 1, changes: [{ kind: 'change', date: '2027-01-05' }] });

    store.undo();
    expect(shifts()).toEqual([]);
  });

  test('knows what you have changed since the last rota', () => {
    const { store, importer } = setUp();
    const amy = rotaOf(openPasted(paper, TODAY)).rota.people[0]!;
    const meanings: Meanings = {
      ...meaningsOf(importer.questions(amy, 'job', null)),
      TR: { kind: 'skip' },
    };
    const { changes } = importer.compare(amy, 'job', meanings);
    importer.apply({ jobId: 'job', changes, meanings, name: amy.name });
    const [first] = store.shiftsBetween('2027-01-04', '2027-01-04');
    const segments = [{ ...first!.segments[0]!, start: '09:00', end: '17:00' }];
    store.change('shift', () => store.save('shift', { ...first!, segments }));
    const next = rotaOf(openPasted(paper.replace('\tE\tL\t', '\tL\tE\t'), TODAY)).rota.people[0]!;
    expect(importer.compare(next, 'job', meanings).changes).toMatchObject([
      { kind: 'change', date: '2027-01-04', edited: true },
      { kind: 'change', date: '2027-01-05', edited: false },
    ]);
  });

  test('a pattern keeps a shift that is not on the rota yet', async () => {
    const { store, importer } = setUp();
    const type = (id: string, name: string, start: string, end: string) => ({
      ...{ id, name, code: name[0], start, end, brk: 0, colour: 'green' },
    });
    const day = type('early', 'Early', '08:00', '16:00');
    const data = {
      ...{ types: [day, type('night', 'Night', '21:00', '07:00')], auto: 'p' },
      patterns: [{ id: 'p', name: 'Mine', start: '2027-01-04', days: ['early', 'night', ''] }],
      shifts: [{ ...day, date: '2027-01-04', type: 'early' }],
    };
    const text = JSON.stringify({
      kind: 'sck-my-kit',
      data: { sck_rota_v1: JSON.stringify(data) },
    });
    const { rota, kit } = rotaOf(
      await openRota({
        ...{ url: '', bytes: async () => strToU8(text), today: TODAY, reader: null as never },
      }),
    );
    const me = rota.people[0]!;
    const questions = importer.questions(me, 'job', kit);
    expect(questions.map(({ dates }) => dates)).toEqual([['2027-01-04'], []]);
    const meanings = meaningsOf(questions);
    const { changes } = importer.compare(me, 'job', meanings);
    const cycle = kit!.pattern!.cycle;
    importer.apply({ jobId: 'job', changes, meanings, name: '', cycle });
    const night = store.shiftTypes().find(({ name }) => name === 'Night')!;
    expect(importer.patternFrom(kit!, 'job')?.cycle).toEqual([early, night.id, null]);
    // Left out by the user, so there is no whole pattern to carry on with.
    const without = { ...meanings, [cycle[1]!]: { kind: 'skip' as const } };
    importer.apply({ jobId: 'job', changes: [], meanings: without, name: '', cycle });
    expect(importer.patternFrom(kit!, 'job')).toBeNull();
  });

  test('brings over My Kit, makes its shift types once, and can carry on with its pattern', () => {
    const { store, importer, shifts } = setUp();
    const type = (id: string, name: string, start: string, end: string) => ({
      ...{ id, name, code: name[0], start, end, brk: 0, colour: 'green' },
    });
    const [day, sleep] = [
      type('early', 'Early', '08:00', '16:00'),
      type('sleep', 'Sleep-in', '22:00', '07:00'),
    ];
    const data = {
      ...{ types: [day, sleep], auto: 'p' },
      patterns: [{ id: 'p', name: 'Mine', start: '2027-01-04', days: ['early', 'sleep', ''] }],
      shifts: [
        { ...day, date: '2027-01-04', type: 'early', note: 'Keys' },
        { ...sleep, date: '2027-01-05', type: 'sleep', note: '' },
      ],
    };
    const text = JSON.stringify({
      kind: 'sck-my-kit',
      data: { sck_rota_v1: JSON.stringify(data) },
    });
    return openRota({
      ...{ url: '', bytes: async () => strToU8(text), today: TODAY, reader: null as never },
    }).then((opened) => {
      const { rota, kit } = rotaOf(opened);
      const me = importer.whoIs(rota, 'job')!;
      const meanings = meaningsOf(importer.questions(me, 'job', kit));
      const { changes } = importer.compare(me, 'job', meanings);
      importer.apply({ jobId: 'job', changes, meanings, name: me.name });
      const made = store.shiftTypes().find(({ name }) => name === 'Sleep-in')!;
      expect(made.segments).toEqual([{ kind: 'sleep_in', start: '22:00', end: '07:00' }]);
      expect(shifts()).toEqual([`04 ${early} planned`, `05 ${made.id} planned`]);
      expect(store.shiftsBetween('2027-01-04', '2027-01-04')[0]).toMatchObject({
        ...{ note: 'Keys', origin: 'import', userEdited: true },
        segments: [{ start: '08:00', end: '16:00' }],
      });
      expect(
        importer.compare(me, 'job', meaningsOf(importer.questions(me, 'job', kit))),
      ).toMatchObject({
        ...{ same: 2, changes: [] },
      });
      expect(importer.patternFrom(kit!, 'job')).toMatchObject({
        ...{
          name: 'Mine',
          anchor: '2027-01-04',
          from: '2027-01-06',
          cycle: [early, made.id, null],
        },
      });
    });
  });
});

describe('opening a file', () => {
  const open = (bytes: Uint8Array, reader: Partial<PageReader> = {}) =>
    openRota({
      url: 'a',
      bytes: async () => bytes,
      today: TODAY,
      reader: { close: () => undefined, ...reader } as PageReader,
    });

  test('says what is wrong with one it cannot read', async () => {
    expect(await open(strToU8('See you soon'))).toEqual({ problem: 'nothing' });
    expect(await open(strToU8('{"a":1}'))).toEqual({ problem: 'otherFile' });
    expect(await open(strToU8('MYSHIFTWORKCALENDAR BACKUP\n{}'))).toEqual({ problem: 'backup' });
    expect(await open(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0, 0]))).toEqual({
      problem: 'oldExcel',
    });
    expect(await open(new Uint8Array([0x50, 0x4b, 3, 4]))).toEqual({ problem: 'otherFile' });
    const broken = { openAsync: () => Promise.reject(new Error('No')) };
    expect(await open(new Uint8Array([0xff, 0xd8, 0]), broken)).toEqual({ problem: 'cannotOpen' });
  });

  test('reads CSV saved by an older Excel', async () => {
    const bytes = new Uint8Array([
      ...strToU8('Name,Mon 4,Tue 5,Wed 6\nZo'),
      0xeb,
      ...strToU8(',E,L,E'),
    ]);
    expect(rotaOf(await open(bytes)).rota.people[0]!.name).toBe('Zoë');
  });

  test('reads every page of a PDF with no lines in its table', async () => {
    const pages: number[] = [];
    const word = (text: string, x0: number, y0: number) => ({
      text,
      x0,
      y0,
      x1: x0 + text.length * 10,
      y1: y0 + 18,
    });
    let page = 0;
    const reader: PageReader = {
      openAsync: async (_, number) => {
        page = number;
        const small = { width: 400, height: 300, grey: new Uint8Array(120_000).fill(255) };
        return { pages: 2, width: 800, height: 600, small };
      },
      wordsAsync: async () => [
        ...['Mon', 'Tue', 'Wed'].map((day, i) =>
          word(`${day}${4 + i + page * 7}`, 200 + i * 100, 60),
        ),
        ...[word('Amy', 20, 100), word('E', 210, 100), word('L', 410, 100)],
      ],
      readAsync: async () => [],
      codeAsync: async () => null,
      close: () => pages.push(-1),
    };
    const { rota } = rotaOf(
      await openRota({
        url: 'a',
        bytes: async () => strToU8('%PDF-1.7'),
        today: TODAY,
        reader,
        onPage: (on) => pages.push(on),
      }),
    );
    expect(pages).toEqual([1, 2, -1]);
    expect(rota.people[0]!.days.map(({ date, text }) => `${date.slice(8)} ${text}`.trim())).toEqual(
      [...['04 E', '05', '06 L', '11 E', '12', '13 L']],
    );
  });
});
