/* Only for looking at screens in a browser while building them. Nothing is kept after a reload. */
import { openDatabaseSync } from 'expo-sqlite';

import type { Sql } from '@/db/sql';
import type { ChosenFile, PictureFolder } from '@/services/backup/backups';
import type { CopyFolder } from '@/services/backup/copies';
import type { Crypto } from '@/services/backup/format';

const missing = (): never => {
  throw new Error('Not in the browser preview');
};
export const newId = () => crypto.randomUUID();
export const openRota = (): Sql => openDatabaseSync(':memory:');
export const openSpare = (): Sql => openDatabaseSync(':memory:', { useNewConnection: true });
export const openCopy = (_path: string): Sql => missing();
export const setRotaAside = (_now: number): void => undefined;
export const copyFolder = (): CopyFolder => ({
  ...{ list: () => [], path: missing, rename: missing, remove: missing },
});
export const pictureFolder = (): PictureFolder => ({
  ...{ read: async () => null, has: () => false, write: missing, remove: missing },
});
const shown = new Map<string, string>();
export const pictureUri = (file: string) => shown.get(file) ?? '';
export const listPictures = (): string[] => [];
export async function keepPicture(uri: string): Promise<string> {
  const name = `${newId()}.jpg`;
  shown.set(name, uri);
  return name;
}
export const phoneCrypto: Crypto = {
  ...{ sha256: missing, randomBytes: missing, deriveKey: missing, seal: missing, open: missing },
};
export const withTemporaryFile = missing;
export const chosenFile: ChosenFile = { create: missing, write: missing };
export const pickBackup = async (): Promise<Uint8Array | null> => null;
