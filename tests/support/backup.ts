import * as nodeCrypto from 'node:crypto';
import * as fs from 'node:fs';
import { tmpdir } from 'node:os';

import type { Sql } from '@/db/sql';
import { createStore } from '@/db/store';
import { createBackups } from '@/services/backup/backups';
import type { Crypto } from '@/services/backup/format';
import { createActions } from '@/services/calendar/actions';
import { createPatterns } from '@/services/calendar/patterns';

import { openNodeSqlite, openTestCalendar } from './node-sqlite';

const utf8 = (text: string) => new TextEncoder().encode(text);
const concat = (...parts: Uint8Array[]) => Uint8Array.from(parts.flatMap((part) => [...part]));

/** The same jobs as the phone does, with Node's own encryption. */
export const nodeCryptoForTests: Crypto = {
  sha256: async (data) => nodeCrypto.createHash('sha256').update(data).digest(),
  randomBytes: (size) => nodeCrypto.randomBytes(size),
  deriveKey: async (passphrase, salt, iterations) =>
    nodeCrypto.pbkdf2Sync(utf8(passphrase), salt, iterations, 32, 'sha256'),
  seal: async (data, key, header) => {
    const iv = nodeCrypto.randomBytes(12);
    const cipher = nodeCrypto.createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(header);
    return concat(iv, cipher.update(data), cipher.final(), cipher.getAuthTag());
  },
  open: async (data, key, header) => {
    const cipher = nodeCrypto.createDecipheriv('aes-256-gcm', key, data.subarray(0, 12));
    cipher.setAAD(header);
    cipher.setAuthTag(data.subarray(-16));
    return concat(cipher.update(data.subarray(12, -16)), cipher.final());
  },
};

const folders: string[] = [];
export const removeTestFolders = () =>
  folders.splice(0).forEach((folder) => fs.rmSync(folder, { recursive: true, force: true }));

export const START = Date.UTC(2027, 0, 1, 12);

/** A whole pretend phone: a rota, a copies folder, pictures and a file in the cloud. */
export function createTestPhone(options: { sql?: Sql; now?: number } = {}) {
  const sql = options.sql ?? openTestCalendar();
  let clock = options.now ?? START;
  const now = () => ++clock;
  const folder = fs.mkdtempSync(`${tmpdir()}/rota-copies-`);
  folders.push(folder);
  const pictures = new Map<string, Uint8Array>();
  const cloud: { file?: Uint8Array; fails?: Error; cancels?: boolean; writes: number } = {
    writes: 0,
  };
  const write = async (bytes: Uint8Array) => {
    if (cloud.fails) throw cloud.fails;
    cloud.file = bytes;
    cloud.writes++;
    return 'cloud';
  };
  const copies = {
    list: () => fs.readdirSync(folder),
    path: (file: string) => `${folder}/${file}`,
    rename: (from: string, to: string) => fs.renameSync(`${folder}/${from}`, `${folder}/${to}`),
    remove: (file: string) => fs.rmSync(`${folder}/${file}`),
  };
  const backups = createBackups({
    sql,
    now,
    crypto: nodeCryptoForTests,
    openSpare: () => openNodeSqlite(),
    openCopy: (path) => openNodeSqlite(path),
    copies,
    pictures: {
      read: async (name) => pictures.get(name) ?? null,
      has: (name) => pictures.has(name),
      write: (name, bytes) => void pictures.set(name, bytes),
      remove: (name) => void pictures.delete(name),
    },
    chosenFile: {
      create: async (name, bytes) => {
        if (cloud.cancels) return null;
        await write(bytes);
        return { target: 'cloud', name };
      },
      write: (_, bytes) => write(bytes),
    },
  });
  const store = createStore({ sql, now });
  let ids = 0;
  return {
    sql,
    backups,
    store,
    actions: createActions(store, () => `new-${++ids}`),
    patterns: createPatterns({ store, newId: () => `new-${++ids}`, now, keepCopy: () => {} }),
    pictures,
    cloud,
    copies,
    folder,
    wait: (milliseconds: number) => void (clock += milliseconds),
    now,
  };
}
