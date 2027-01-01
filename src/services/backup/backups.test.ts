import * as fs from 'node:fs';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';

import { readContents } from '@/db/contents';
import { latestVersion, migrations } from '@/db/migrations';
import { userTableNames } from '@/db/schema';
import { createStore } from '@/db/store';
import { backupName } from '@/services/backup/backups';
import { takeDailyCopy } from '@/services/backup/copies';
import { BackupError } from '@/services/backup/errors';
import { type Backup, pack, toHex, unpack } from '@/services/backup/format';
import { fillWithSampleRota } from '@/services/backup/sample-rota.fixtures';
import type { Sql } from '@/db/sql';

import {
  START,
  createTestPhone,
  nodeCryptoForTests as crypto,
  removeTestFolders,
} from '../../../tests/support/backup';
import { openTestCalendar } from '../../../tests/support/node-sqlite';

afterAll(removeTestFolders);

const DAY = 86_400_000;
const rota = (sql: Sql) => JSON.stringify(readContents(sql));
const problem = async (work: () => unknown) => {
  try {
    await work();
  } catch (error) {
    if (error instanceof BackupError) return error.problem;
    throw error;
  }
  return 'none';
};
const picture = (seed: number) => Uint8Array.from({ length: 5000 }, (_, i) => (i * seed) % 256);

function fullPhone() {
  const phone = createTestPhone();
  fillWithSampleRota(phone.store);
  ['job-a', 'job-b', 'job-c'].forEach((id, i) => phone.pictures.set(`${id}.jpg`, picture(i + 3)));
  return phone;
}
/** Small, for tests about the file and not about what is in it. */
function smallPhone() {
  const phone = createTestPhone();
  addJob(phone, 'j', 'Oak House');
  return phone;
}
const addJob = (phone: { store: ReturnType<typeof createStore> }, id: string, name: string) =>
  phone.store.change('add', () =>
    phone.store.save('job', {
      id,
      name,
      colour: '#000',
      nation: 'wales',
      hours: 'fixed',
      payOptions: {},
      position: 0,
    }),
  );
const shift = (id: string, jobId: string) => ({
  id,
  jobId,
  date: '2027-01-10',
  status: 'planned' as const,
  origin: 'manual' as const,
  segments: [{ kind: 'work' as const, start: '09:00', end: '17:00' }],
  userEdited: true,
});

describe('a five-year rota with three jobs', () => {
  it.each([
    ['without a passphrase', null],
    ['with a passphrase', 'café 7 blue doors'],
  ])('moves to a new phone exactly, %s', async (_, passphrase) => {
    const old = fullPhone();
    const counts = Object.values(readContents(old.sql).tables).map((table) => table.rows.length);
    expect(Math.min(...counts)).toBeGreaterThan(0);
    await old.backups.setPassphrase(passphrase);
    const file = await old.backups.makeFile();

    const fresh = createTestPhone();
    // Another phone may store the accent in the other way.
    const preview = await fresh.backups.open(file, passphrase?.normalize('NFD'));
    expect(preview.summary.jobs).toBe(3);
    expect(preview.summary.shifts).toBe(preview.replace.shift.added);
    expect(preview.summary.shifts).toBeGreaterThan(2_500);
    expect(rota(fresh.sql)).not.toBe(rota(old.sql));
    fresh.backups.restore(preview, 'replace');
    expect(rota(fresh.sql)).toBe(rota(old.sql));
    expect([...fresh.pictures]).toEqual([...old.pictures]);

    // Merging with what is already there must change nothing.
    const again = await fresh.backups.open(file, passphrase ?? undefined);
    fresh.backups.restore(again, 'merge');
    expect(rota(fresh.sql)).toBe(rota(old.sql));
  });
});

describe('a file that is not right', () => {
  it('is refused wherever it is damaged, and the rota is untouched', async () => {
    const phone = smallPhone();
    const file = await phone.backups.makeFile();
    const before = rota(phone.sql);
    for (let i = 0; i < file.length; i += 1) {
      const broken = Uint8Array.from(file);
      broken[i]! ^= 0x10;
      // `savedAt` is only for display when there is no passphrase, so one digit may differ.
      const found = await problem(() => phone.backups.open(broken));
      const inDate = strFromU8(file.subarray(0, i + 1)).match(/"savedAt":\d+$/);
      if (!inDate) expect([i, found]).not.toEqual([i, 'none']);
    }
    for (const length of [0, 5, 27, 60, 200, file.length - 1]) {
      expect(await problem(() => phone.backups.open(file.subarray(0, length)))).not.toBe('none');
    }
    expect(rota(phone.sql)).toBe(before);
    expect(phone.copies.list()).toEqual([]);
  });

  it('says what is wrong', async () => {
    const phone = smallPhone();
    const contents = readContents(phone.sql);
    const plain: Backup = { savedAt: START, contents, pictures: [] };
    const file = await pack(crypto, plain);
    const open = (bytes: Uint8Array, passphrase?: string) =>
      problem(() => phone.backups.open(bytes, passphrase));
    expect(await open(strToU8('a holiday photo'))).toBe('notABackup');
    expect(await open(file.subarray(0, file.length - 5))).toBe('damaged');
    const text = strFromU8(file, true);
    expect(await open(strToU8(text.replace('"format":1', '"format":2'), true))).toBe(
      'newerVersion',
    );
    const newer = { ...contents, version: latestVersion + 1 };
    expect(await open(await pack(crypto, { ...plain, contents: newer }))).toBe('newerVersion');

    await phone.backups.setPassphrase('right');
    const locked = await phone.backups.makeFile();
    expect(await open(locked)).toBe('needsPassphrase');
    expect(await open(locked, 'wrong')).toBe('wrongPassphrase');
    expect(await open(locked, 'right')).toBe('none');
    const moved = strFromU8(locked, true).replace(/"savedAt":\d/, '"savedAt":9');
    expect(await open(strToU8(moved, true), 'right')).toBe('wrongPassphrase');
  });

  it.each([
    ['another table', (t: Tables) => (t.device_state = { columns: ['id'], rows: [] })],
    ['the undo history', (t: Tables) => (t.change_log = { columns: ['id'], rows: [] })],
    ['a missing table', (t: Tables) => delete t.shift],
    ['another column', (t: Tables) => t.job!.columns.push('id) --')],
    ['a short row', (t: Tables) => t.job!.rows[0]!.pop()],
    ['words for a number', (t: Tables) => (t.job!.rows[0]![1] = 'soon')],
    ['the same id twice', (t: Tables) => t.job!.rows.push(t.job!.rows[0]!)],
    ['a picture path', (t: Tables) => (t.attachment!.rows[0]![3] = '../../SQLite/calendar.db')],
    ['a shift without a job', (t: Tables) => (t.shift!.rows[0]![2] = 'missing')],
    [
      'a shift that cannot be worked out',
      (t: Tables) => {
        const segments = [{ kind: 'work', start: '9am', end: '17:00' }];
        t.shift!.rows[0]![7] = JSON.stringify(segments);
      },
    ],
  ])('is refused when it holds %s', async (_, spoil) => {
    const phone = smallPhone();
    phone.store.change('add', () => {
      phone.store.save('shift', shift('s', 'j'));
      phone.store.save('attachment', { id: 'p', shiftId: 's', file: 'a.jpg', addedAt: 1 });
    });
    const contents = readContents(phone.sql);
    expect(contents.tables.attachment!.columns[3]).toBe('file');
    expect(contents.tables.shift!.columns.slice(2, 3)).toEqual(['job_id']);
    expect(contents.tables.shift!.columns[7]).toBe('segments');
    spoil(contents.tables);
    const file = await pack(crypto, { savedAt: START, contents, pictures: [] });
    const before = rota(phone.sql);
    expect(await problem(() => phone.backups.open(file))).toBe('damaged');
    expect(rota(phone.sql)).toBe(before);
  });

  it('cannot write a picture outside the pictures folder', async () => {
    const phone = smallPhone();
    const contents = readContents(phone.sql);
    const pictures = [{ name: '../SQLite/calendar.db', bytes: picture(2) }];
    const file = await pack(crypto, { savedAt: START, contents, pictures });
    expect(await problem(() => phone.backups.open(file))).toBe('damaged');
  });
  type Tables = Backup['contents']['tables'];
});

describe('restoring', () => {
  it('can be taken back with the copy made just before it', async () => {
    const phone = smallPhone();
    const file = await phone.backups.makeFile();
    addJob(phone, 'k', 'Elm House');
    const before = rota(phone.sql);
    phone.backups.restore(await phone.backups.open(file), 'replace');
    expect(phone.store.jobs()).toHaveLength(1);
    expect(phone.store.nextUndo()).toBeNull();
    const [copy] = phone.backups.copies();
    expect(copy!.reason).toBe('restore');
    phone.backups.restore(phone.backups.openCopy(copy!), 'replace');
    expect(rota(phone.sql)).toBe(before);
  });

  it('changes nothing if the safety copy cannot be made, or the restore fails', async () => {
    const phone = smallPhone();
    const file = await phone.backups.makeFile();
    addJob(phone, 'k', 'Elm House');
    const before = rota(phone.sql);
    const preview = await phone.backups.open(file);
    const { path } = phone.copies;
    phone.copies.path = (name) => `/no/such/folder/${name}`;
    expect(await problem(() => phone.backups.restore(preview, 'replace'))).toBe('noCopy');
    phone.copies.path = path;
    const broken = { ...preview, contents: { ...preview.contents, tables: {} } };
    broken.pictures = [{ name: 'new.jpg', bytes: picture(1) }];
    expect(await problem(() => phone.backups.restore(broken, 'replace'))).toBe('notSaved');
    expect(rota(phone.sql)).toBe(before);
    expect(phone.pictures.size).toBe(0);
    // Undo still works, so the change log was put back as well.
    expect(phone.store.undo()).not.toBeNull();
    expect(phone.store.jobs()).toHaveLength(1);
  });

  it('keeps facts about this phone, and never puts them in a file', async () => {
    const phone = smallPhone();
    await phone.backups.setPassphrase('blue');
    await phone.backups.chooseFile();
    const { contents } = await unpack(crypto, phone.cloud.file!, 'blue');
    expect(Object.keys(contents.tables).sort()).toEqual([...userTableNames, 'deleted_row'].sort());
    phone.backups.restore(await phone.backups.open(phone.cloud.file!, 'blue'), 'replace');
    expect(phone.backups.status()).toMatchObject({ hasPassphrase: true, outOfDate: true });
    expect(phone.backups.status().fileName).not.toBeNull();
  });
});

describe('merging two phones', () => {
  /** Two phones that start the same. The second is an hour ahead, so its changes are later. */
  async function twoPhones() {
    const a = smallPhone();
    a.store.change('add', () => {
      a.store.save('shift', shift('s1', 'j'));
      a.store.save('shift', shift('s2', 'j'));
    });
    const b = createTestPhone({ now: START + 3_600_000 });
    b.backups.restore(await b.backups.open(await a.backups.makeFile()), 'replace');
    const mergeIntoA = async () => {
      const preview = await a.backups.open(await b.backups.makeFile());
      a.backups.restore(preview, 'merge');
      return preview.merge;
    };
    return { a, b, mergeIntoA };
  }
  const note = (phone: ReturnType<typeof smallPhone>, id: string, text: string) =>
    phone.store.change('edit', () => phone.store.save('shift', { ...shift(id, 'j'), note: text }));

  it('keeps additions from both, and the later of two edits', async () => {
    const { a, b, mergeIntoA } = await twoPhones();
    note(a, 's1', 'older');
    note(a, 's2', 'only here');
    note(b, 's1', 'newer');
    a.store.change('add', () => a.store.save('shift', shift('from-a', 'j')));
    b.store.change('add', () => b.store.save('shift', shift('from-b', 'j')));
    const found = await mergeIntoA();
    expect(found.shift).toEqual({ added: 1, changed: 1, removed: 0 });
    const notes = a.store.shiftsBetween('2027-01-01', '2027-02-01').map((s) => [s.id, s.note]);
    expect(notes).toEqual([
      ['from-a', null],
      ['from-b', null],
      ['s1', 'newer'],
      ['s2', 'only here'],
    ]);
  });

  it('carries deletions across, and does not bring back what was deleted here', async () => {
    const { a, b, mergeIntoA } = await twoPhones();
    a.store.change('drop', () => a.store.remove('shift', 's1'));
    b.store.change('drop', () => b.store.remove('shift', 's2'));
    expect((await mergeIntoA()).shift).toEqual({ added: 0, changed: 0, removed: 1 });
    expect(a.store.shiftsBetween('2027-01-01', '2027-02-01')).toEqual([]);
  });

  it('brings back something undone here only if it was changed later there', async () => {
    const { a, mergeIntoA } = await twoPhones();
    note(a, 's1', 'mistake');
    const withMistake = await a.backups.makeFile();
    a.store.undo();
    a.backups.restore(await a.backups.open(withMistake), 'merge');
    expect(a.store.get('shift', 's1')?.note).toBeNull();
    await mergeIntoA();
    expect(a.store.get('shift', 's1')?.note).toBeNull();
  });

  it('keeps a job that one phone deleted if the other added a shift to it', async () => {
    const { a, b, mergeIntoA } = await twoPhones();
    a.store.change('add', () => a.store.save('shift', shift('kept', 'j')));
    b.store.change('drop', () => b.store.remove('job', 'j'));
    a.store.change('add', () => a.store.save('shift', shift('later', 'j')));
    await mergeIntoA();
    // Phone B's deletion is later than both, but these shifts only ever existed on phone A.
    expect(a.store.jobs().map((j) => j.id)).toEqual(['j']);
    expect(a.store.shiftsBetween('2027-01-01', '2027-02-01').map((s) => s.id)).toEqual([
      'kept',
      'later',
    ]);
  });

  it('gives the same rota whichever phone does it', async () => {
    const { a, b, mergeIntoA } = await twoPhones();
    note(a, 's1', 'a');
    b.store.change('drop', () => b.store.remove('shift', 's2'));
    addJob(b, 'k', 'Elm House');
    const fromA = await a.backups.makeFile();
    await mergeIntoA();
    b.backups.restore(await b.backups.open(fromA), 'merge');
    expect(rota(a.sql)).toBe(rota(b.sql));
  });
});

describe('copies on the phone', () => {
  const toDate = (at: number) => new Date(at).toISOString().slice(0, 10);

  it('are made once a day and kept for a week, apart from the others', async () => {
    const phone = smallPhone();
    const daily = () => takeDailyCopy(phone.sql, phone.copies, phone.now(), toDate);
    phone.backups.takeCopy('pattern');
    for (let day = 0; day < 10; day++) {
      expect(daily()).not.toBeNull();
      expect(daily()).toBeNull();
      phone.wait(DAY);
    }
    const reasons = phone.backups.copies().map((copy) => copy.reason);
    expect(reasons).toEqual([...Array<string>(7).fill('daily'), 'pattern']);
  });

  it('are not made of an empty rota', async () => {
    const phone = createTestPhone();
    expect(takeDailyCopy(phone.sql, phone.copies, phone.now(), toDate)).toBeNull();
  });

  it('are refused if damaged, and never changed by looking at them', async () => {
    const phone = smallPhone();
    const copy = phone.backups.takeCopy('daily');
    const path = phone.copies.path(copy.file);
    const bytes = toHex(fs.readFileSync(path));
    expect(phone.backups.openCopy(copy).summary.jobs).toBe(1);
    expect(toHex(fs.readFileSync(path))).toBe(bytes);
    fs.writeFileSync(path, strToU8('not a database at all, just some words'.repeat(200)));
    expect(await problem(() => phone.backups.openCopy(copy))).toBe('damaged');
  });
});

describe('the backup file', () => {
  it('is written only when something has changed', async () => {
    const phone = smallPhone();
    await phone.backups.updateFileIfNeeded();
    expect(phone.cloud.writes).toBe(0);
    expect(await phone.backups.chooseFile()).toBe(true);
    await phone.backups.updateFileIfNeeded();
    expect(phone.cloud.writes).toBe(1);
    addJob(phone, 'k', 'Elm House');
    expect(phone.backups.status().outOfDate).toBe(true);
    await Promise.all([phone.backups.updateFileIfNeeded(), phone.backups.updateFileIfNeeded()]);
    expect(phone.cloud.writes).toBe(2);
    expect(phone.backups.status().outOfDate).toBe(false);
    phone.store.undo();
    expect(phone.backups.status().outOfDate).toBe(true);
  });

  it('shows a failed save until one works', async () => {
    const phone = smallPhone();
    await phone.backups.chooseFile();
    const { savedAt } = phone.backups.status();
    addJob(phone, 'k', 'Elm House');
    phone.cloud.fails = new BackupError('noAccess');
    await phone.backups.updateFileIfNeeded();
    expect(phone.backups.status()).toMatchObject({ savedAt, failed: { problem: 'noAccess' } });
    expect(await problem(() => phone.backups.updateFile())).toBe('noAccess');
    phone.cloud.fails = new Error('odd');
    expect(await problem(() => phone.backups.updateFile())).toBe('notSaved');
    delete phone.cloud.fails;
    await phone.backups.updateFileIfNeeded();
    expect(phone.backups.status()).toMatchObject({ failed: null, outOfDate: false });
  });

  it('gives each file its own name, so that one never takes the place of another', async () => {
    const phone = smallPhone();
    const names = [];
    for (let i = 0; i < 2; i++) {
      await phone.backups.chooseFile();
      names.push(phone.backups.status().fileName);
      phone.wait(1000);
    }
    expect(names[0]).toMatch(/^My Shift Work Calendar 2027-01-01 at 12\.00\.\d\d\.backup$/);
    expect(names[1]).not.toBe(names[0]);
    // In summer, London is an hour ahead of the phone's own count.
    expect(backupName(Date.UTC(2027, 6, 1, 23, 5, 9))).toContain('2027-07-02 at 00.05.09');
  });

  it('changes nothing if the user decides not to choose one', async () => {
    const phone = smallPhone();
    phone.cloud.cancels = true;
    expect(await phone.backups.chooseFile()).toBe(false);
    expect(phone.backups.status()).toMatchObject({ fileName: null, savedAt: null });
  });

  it('can be left, and needs saving again after the passphrase changes', async () => {
    const phone = smallPhone();
    await phone.backups.chooseFile();
    await phone.backups.setPassphrase('blue');
    expect(phone.backups.status().outOfDate).toBe(true);
    await phone.backups.updateFile();
    expect(await problem(() => phone.backups.open(phone.cloud.file!))).toBe('needsPassphrase');
    await phone.backups.setPassphrase(null);
    await phone.backups.updateFile();
    expect(await problem(() => phone.backups.open(phone.cloud.file!))).toBe('none');
    phone.backups.stopUsingFile();
    addJob(phone, 'k', 'Elm House');
    await phone.backups.updateFile();
    expect(phone.cloud.writes).toBe(3);
  });

  it('asks gently after 30 days without a backup, then leaves the user alone', async () => {
    const phone = smallPhone();
    expect(phone.backups.status().remind).toBe(false);
    phone.wait(31 * DAY);
    expect(phone.backups.status().remind).toBe(true);
    phone.backups.closeReminder();
    expect(phone.backups.status().remind).toBe(false);
    phone.wait(31 * DAY);
    expect(phone.backups.status().remind).toBe(true);
    await phone.backups.chooseFile();
    phone.wait(31 * DAY);
    // Nothing has changed since the backup, so there is nothing to ask about.
    expect(phone.backups.status().remind).toBe(false);
  });
});

// Run `npm run save-backup-sample` before adding a migration, so the test below has that version.
if (process.env.SAVE_BACKUP) {
  it('saves a backup made by this version', async () => {
    const phone = fullPhone();
    const save = async (name: string) =>
      fs.writeFileSync(`tests/old-backups/${name}.backup`, await phone.backups.makeFile());
    await save(`version-${latestVersion}`);
    await phone.backups.setPassphrase('blue door');
    await save(`version-${latestVersion}-locked`);
  });
}

it('opens a backup from every earlier version of the app', async () => {
  const saved = fs.readdirSync('tests/old-backups').filter((name) => name.endsWith('.backup'));
  for (let version = 1; version <= migrations.length; version++) {
    expect(saved).toContain(`version-${version}.backup`);
  }
  for (const name of saved) {
    const phone = createTestPhone({ sql: openTestCalendar() });
    const file = Uint8Array.from(fs.readFileSync(`tests/old-backups/${name}`));
    const preview = await phone.backups.open(
      file,
      name.includes('locked') ? 'blue door' : undefined,
    );
    phone.backups.restore(preview, 'replace');
    expect([name, phone.store.jobs().length]).toEqual([name, 3]);
  }
});

it('uses a normal zip inside, so the data is never trapped in this app', async () => {
  const phone = smallPhone();
  const file = await phone.backups.makeFile();
  const files = unzipSync(file.subarray(file.indexOf(10, 27) + 1));
  const data = JSON.parse(strFromU8(files['rota.json']!)) as Backup['contents'];
  expect(data.tables.job!.rows).toHaveLength(1);
  expect(Object.keys(unzipSync(zipSync(files)))).toEqual(['rota.json']);
});
