import * as fs from 'node:fs';
import { tmpdir } from 'node:os';

import { latestVersion, versionOf } from '@/db/migrations';
import { createStore } from '@/db/store';
import { listCopies } from '@/services/backup/copies';
import { openCalendar } from '@/services/calendar/open';

import { createTestPhone, removeTestFolders } from '../../../tests/support/backup';
import { openNodeSqlite, openTestCalendar } from '../../../tests/support/node-sqlite';

const folder = fs.mkdtempSync(`${tmpdir()}/rota-open-`);
afterAll(() => {
  removeTestFolders();
  fs.rmSync(folder, { recursive: true, force: true });
});
let files = 0;
const newFile = () => `${folder}/${files++}.db`;
const { copies } = createTestPhone();
const open = (path: string) =>
  openCalendar(
    () => openNodeSqlite(path),
    copies,
    () => 1_000,
  );

it('makes a new rota, ready to use, and opens it again later', () => {
  const path = newFile();
  const first = open(path);
  if (!('sql' in first)) throw new Error(first.problem);
  const store = createStore({ sql: first.sql, now: () => 1 });
  const row = { id: 'j', name: 'Oak', colour: '#000', nation: 'wales' as const, position: 0 };
  store.change('add', () => store.save('job', { ...row, hours: 'fixed', payOptions: {} }));
  first.sql.closeSync();
  const again = open(path);
  if (!('sql' in again)) throw new Error(again.problem);
  expect(versionOf(again.sql)).toBe(latestVersion);
  const reopened = createStore({ sql: again.sql, now: () => 2 });
  expect(reopened.jobs()).toHaveLength(1);
  // Undo still works after closing the app.
  reopened.undo();
  expect(reopened.jobs()).toEqual([]);
  again.sql.closeSync();
  // One file, so a phone backup always gets all of it.
  expect(fs.existsSync(`${path}-wal`)).toBe(false);
  expect(listCopies(copies)).toEqual([]);
});

it.each([
  ['is not a database', (path: string) => fs.writeFileSync(path, 'some words '.repeat(900))],
  [
    'has a damaged part',
    (path: string) => {
      const sql = openTestCalendar(path);
      const store = createStore({ sql, now: () => 1 });
      store.change('add', () => {
        for (let i = 0; i < 500; i++) store.save('setting', { id: `s${i}`, value: 'x'.repeat(50) });
      });
      sql.closeSync();
      const bytes = Uint8Array.from(fs.readFileSync(path));
      bytes.fill(0xff, bytes.length / 2, bytes.length / 2 + 9_000);
      fs.writeFileSync(path, bytes);
    },
  ],
])('says so when the file %s, and leaves it alone', (_, spoil) => {
  const path = newFile();
  spoil(path);
  const before = fs.readFileSync(path);
  expect(open(path)).toEqual({ problem: 'damaged' });
  expect(fs.readFileSync(path)).toEqual(before);
});

it('does not open a rota from a newer version of the app', () => {
  const path = newFile();
  const sql = openTestCalendar(path);
  sql.execSync(`PRAGMA user_version = ${latestVersion + 1}`);
  sql.closeSync();
  expect(open(path)).toEqual({ problem: 'newerVersion' });
});
