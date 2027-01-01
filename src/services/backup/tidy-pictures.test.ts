import { openNodeSqlite } from '../../../tests/support/node-sqlite';
import { START, createTestPhone, removeTestFolders } from '../../../tests/support/backup';
import { takeCopy } from './copies';
import { newPictureName, unusedPictures } from './tidy-pictures';

afterAll(removeTestFolders);
const DAY = 24 * 60 * 60_000;

it('deletes a picture only when the rota, undo and every copy have stopped using it', () => {
  const { store, sql, copies } = createTestPhone();
  const names = ['shown', 'undo', 'copied', 'unused'].map((name) => newPictureName(START, name));
  const unused = (now = START + 2 * DAY) =>
    unusedPictures({ files: names, sql, copies, openCopy: openNodeSqlite, now });
  const [shown, undo, copied, never] = names as [string, string, string, string];
  store.change('add', () => {
    store.save('job', {
      ...{ id: 'j', name: 'Oak', colour: '#000000', nation: 'wales', hours: 'fixed' },
      ...{ payOptions: {}, position: 0 },
    });
    store.save('shift', {
      ...{ id: 's', jobId: 'j', date: '2027-01-01', status: 'planned', origin: 'manual' },
      ...{ segments: [{ kind: 'work', start: '07:00', end: '15:00' }], userEdited: true },
    });
    [shown, undo, copied].forEach((file) =>
      store.save('attachment', { id: file, shiftId: 's', file, addedAt: START }),
    );
  });
  takeCopy(sql, copies, 'daily', START);
  store.change('remove', () => [undo, copied].forEach((id) => store.remove('attachment', id)));
  expect(unused()).toEqual([never]);
  expect(unused(START + DAY / 2)).toEqual([]);

  sql.runSync('DELETE FROM change_action');
  expect(unused()).toEqual([never]);
  copies.list().forEach((file) => copies.remove(file));
  expect(unused()).toEqual([undo, copied, never]);
});
