import * as ExpoCrypto from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import { defaultDatabaseDirectory, openDatabaseSync } from 'expo-sqlite';

import type { Sql } from '@/db/sql';
import type { ChosenFile, PictureFolder } from '@/services/backup/backups';
import type { CopyFolder } from '@/services/backup/copies';
import { BackupError } from '@/services/backup/errors';
import { type Crypto, fromHex, toHex } from '@/services/backup/format';
import { newPictureName } from '@/services/backup/tidy-pictures';

import BackupFile from '../../../modules/backup-file';

/* Everything here talks to the phone. The names of the folders are also in plugins/with-backup-rules.js. */

const plainPath = (uri: string) => decodeURIComponent(uri.replace(/^file:\/\//, ''));
function folder(name: string): Directory {
  const directory = new Directory(Paths.document, name);
  directory.create({ intermediates: true, idempotent: true });
  return directory;
}

const DATABASE = 'calendar.db';
export const newId = () => ExpoCrypto.randomUUID();
export const openRota = (): Sql => openDatabaseSync(DATABASE);
/** In memory, and gone when closed. */
export const openSpare = (): Sql => openDatabaseSync(':memory:', { useNewConnection: true });
export const openCopy = (path: string): Sql => {
  const at = path.lastIndexOf('/');
  return openDatabaseSync(path.slice(at + 1), { useNewConnection: true }, path.slice(0, at));
};

/** Sets a damaged rota aside, in case it can be rescued, so that a new one can take its place. */
export function setRotaAside(now: number): void {
  for (const ending of ['', '-journal', '-wal', '-shm']) {
    const file = new File(`file://${defaultDatabaseDirectory as string}`, DATABASE + ending);
    if (file.exists) file.rename(`damaged-${now}.db${ending}`);
  }
}

export const copyFolder = (name = 'copies'): CopyFolder => {
  const directory = folder(name);
  return {
    list: () => directory.list().map((entry) => entry.name),
    path: (file) => plainPath(new File(directory, file).uri),
    rename: (from, to) => new File(directory, from).rename(to),
    remove: (file) => new File(directory, file).delete(),
  };
};

export const pictureFolder = (name = 'pictures'): PictureFolder => {
  const directory = folder(name);
  return {
    read: async (file) => {
      const picture = new File(directory, file);
      return picture.exists ? picture.bytes() : null;
    },
    has: (file) => new File(directory, file).exists,
    write: (file, bytes) => new File(directory, file).writeSync(bytes),
    remove: (file) => new File(directory, file).delete(),
  };
};

/** For showing a picture on screen. */
export const pictureUri = (file: string) => new File(folder('pictures'), file).uri;
export const listPictures = () =>
  folder('pictures')
    .list()
    .map((entry) => entry.name);
/** Keeps our own copy, because the phone may clear the one the camera or the picker made. */
export async function keepPicture(uri: string): Promise<string> {
  const name = newPictureName(Date.now(), ExpoCrypto.randomUUID());
  await new File(uri).copy(new File(folder('pictures'), name));
  return name;
}

export const phoneCrypto: Crypto = {
  sha256: async (data) =>
    new Uint8Array(
      await ExpoCrypto.digest(
        ExpoCrypto.CryptoDigestAlgorithm.SHA256,
        data as Uint8Array<ArrayBuffer>,
      ),
    ),
  randomBytes: (size) => ExpoCrypto.getRandomBytes(size),
  deriveKey: async (passphrase, salt, iterations) =>
    fromHex(await BackupFile.deriveKeyAsync(passphrase, toHex(salt), iterations)),
  seal: async (data, key, header) => {
    const imported = await ExpoCrypto.AESEncryptionKey.import(key);
    const sealed = await ExpoCrypto.aesEncryptAsync(data, imported, { additionalData: header });
    return sealed.combined();
  },
  open: async (data, key, header) => {
    const imported = await ExpoCrypto.AESEncryptionKey.import(key);
    const sealed = ExpoCrypto.AESSealedData.fromCombined(data);
    return ExpoCrypto.aesDecryptAsync(sealed, imported, {
      additionalData: header,
      output: 'bytes',
    });
  },
};

/** A cloud app can take for ever without signal. Do not let it block the next backup. */
const PATIENCE = 90_000;
function inTime<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new BackupError('notSaved', 'Took too long')), PATIENCE);
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}
const explain = (error: unknown): BackupError => {
  if (error instanceof BackupError) return error;
  const code = (error as { code?: unknown } | null)?.code;
  return new BackupError(code === 'ERR_NO_ACCESS' ? 'noAccess' : 'notSaved', error);
};

/** Puts the bytes in a file of our own for a moment, which is how files are handed around. */
export async function withTemporaryFile<T>(
  name: string,
  bytes: Uint8Array,
  work: (uri: string) => Promise<T>,
): Promise<T> {
  // Its own folder, because two can be needed at once with the same name.
  const directory = new Directory(Paths.cache, `backup-${ExpoCrypto.randomUUID()}`);
  try {
    directory.create({ intermediates: true });
    const file = new File(directory, name);
    await file.write(bytes);
    return await work(file.uri);
  } catch (error) {
    throw explain(error);
  } finally {
    if (directory.exists) directory.delete();
  }
}

export const chosenFile: ChosenFile = {
  // No time limit here: the user is choosing where to put it.
  create: (name, bytes) =>
    withTemporaryFile(name, bytes, (uri) => BackupFile.createAsync(uri, name)),
  write: (target, bytes) =>
    withTemporaryFile('backup', bytes, (uri) => inTime(BackupFile.writeAsync(target, uri))),
};

/** Null if the user changes their mind. */
export async function pickBackup(): Promise<Uint8Array | null> {
  const picked = await File.pickFileAsync({ mimeTypes: '*/*' });
  if (picked.canceled) return null;
  return picked.result.bytes();
}
