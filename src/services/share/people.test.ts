import { unzlibSync } from 'fflate';
import makeCode from 'qrcode-generator';

import { createStore } from '@/db/store';
import { readSnapshot } from '@/domain/share/snapshot';

import { openTestCalendar } from '../../../tests/support/node-sqlite';
import { addPerson, mySnapshot, readCalendarPeople, readPeople } from './people';
import { dataUri, qrPicture } from './qr';

const open = () => createStore({ sql: openTestCalendar(), now: () => 1 });

test('a snapshot has only a name and the times at work', () => {
  const store = open();
  store.change('a', () => {
    store.save('job', {
      ...{ id: 'j', name: 'SECRETJOB', colour: '#0f5257', nation: 'wales', hours: 'fixed' },
      ...{ payOptions: {}, position: 0 },
    });
    const add = (date: string, status: 'planned' | 'sick' | 'leave') =>
      store.save('shift', {
        ...{ id: date, jobId: 'j', date, status, origin: 'manual', userEdited: false },
        ...{ note: 'SECRETNOTE', segments: [{ kind: 'sleep_in', start: '22:00', end: '07:00' }] },
      });
    add('2027-01-04', 'planned');
    add('2027-01-05', 'sick');
    add('2027-01-06', 'leave');
  });
  const text = mySnapshot(store, 'Sam', '2027-01-04', 3);
  expect(text).toBe('MSWC1|2027-01-04|Sam|2200-0700|A..');
  const person = addPerson(store, () => 'new', text, 'No name')!;
  expect(addPerson(store, () => 'other', text.replace('A..', '...'), 'No name')!.id).toBe(
    person.id,
  );
  expect(readPeople(store)).toMatchObject([{ name: 'Sam', to: '2027-01-06', busy: [] }]);
  expect(addPerson(store, () => 'x', 'https://example.com', 'No name')).toBeNull();
});

test('a shared calendar counts timed events only, and waits for permission', async () => {
  const calendar = { id: 'its-id', title: 'Sam', account: 'me' };
  const at = Date.parse('2027-01-04T07:00Z');
  const event = { title: 'Work', notes: '', colour: '#000', start: at, end: at + 3_600_000 };
  let allowed = true;
  const port = {
    allowed: async () => allowed,
    list: async () => [{ ...calendar, colour: '#000', canChange: false }],
    events: async (id: string) => [
      { ...event, id, days: null },
      { ...event, id: 'b', days: { first: '2027-01-04', last: '2027-01-04' } },
    ],
  } as never;
  // A calendar that is no longer there is left out.
  const gone = { ...calendar, title: 'Gone' };
  const read = () => readCalendarPeople(port, [calendar, gone], '2027-01-01', '2027-02-01');
  expect(await read()).toMatchObject([{ busy: [{ start: at / 60_000, end: at / 60_000 + 60 }] }]);
  allowed = false;
  expect(await read()).toEqual([]);
});

test('the picture of a code is the code', () => {
  const text = `MSWC1|2027-01-04|Zo%C3%AB|0700-1430|${'A.'.repeat(45)}`;
  const png = qrPicture(text, 1);
  const code = makeCode(0, 'L');
  code.addData(text, 'Byte');
  code.make();
  const count = code.getModuleCount();
  const view = new DataView(png.buffer);
  expect(view.getUint32(16)).toBe(count + 8);
  const length = view.getUint32(33);
  const rows = unzlibSync(png.subarray(41, 41 + length));
  const wide = Math.ceil((count + 8) / 8) + 1;
  const isWhite = (x: number, y: number) =>
    (rows[y * wide + 1 + (x >> 3)]! & (128 >> (x & 7))) !== 0;
  for (let y = 0; y < count + 8; y++)
    for (let x = 0; x < count + 8; x++) {
      const inside = x >= 4 && y >= 4 && x < count + 4 && y < count + 4;
      expect(isWhite(x, y)).toBe(!inside || !code.isDark(y - 4, x - 4));
    }
  const [start, data] = dataUri(png).split(',');
  expect(start).toBe('data:image/png;base64');
  expect(Uint8Array.from(atob(data!), (letter) => letter.charCodeAt(0))).toEqual(png);
  expect(readSnapshot(text)?.name).toBe('Zoë');
});
