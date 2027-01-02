import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';

import type { Contents } from '@/db/contents';
import { BackupError } from '@/services/backup/errors';

/*
 * A backup file is:
 *   MYSHIFTWORKCALENDAR BACKUP
 *   {"format":1, ...}            <- the header, one line
 *   <payload>                    <- a zip holding rota.json and pictures/
 * With a passphrase the payload is encrypted and the header is protected from changes too.
 * Formats already in users' hands must always stay readable. See docs/decisions/0011.
 */
/** How every backup starts. */
export const MAGIC = 'MYSHIFTWORKCALENDAR BACKUP\n';
const FORMAT = 1;
const DATA = 'rota.json';
const PICTURES = 'pictures/';
/** Our limit on what a file may unpack to, so a broken one cannot use up the phone's memory. */
const MAX_UNPACKED_BYTES = 1_000_000_000;
/** OWASP's figure for PBKDF2 with SHA-256. Stored in each file, so it can be raised later. */
export const KEY_ITERATIONS = 600_000;
const MAX_KEY_ITERATIONS = 10_000_000;

export type Crypto = {
  sha256(data: Uint8Array): Promise<Uint8Array>;
  randomBytes(size: number): Uint8Array;
  deriveKey(passphrase: string, salt: Uint8Array, iterations: number): Promise<Uint8Array>;
  /** AES-256-GCM. `header` is not hidden, but opening fails if it has been changed. */
  seal(data: Uint8Array, key: Uint8Array, header: Uint8Array): Promise<Uint8Array>;
  open(data: Uint8Array, key: Uint8Array, header: Uint8Array): Promise<Uint8Array>;
};
/** Made from the passphrase, which is itself never kept. */
export type BackupKey = { key: string; salt: string; iterations: number };
export type Picture = { name: string; bytes: Uint8Array };
export type Backup = { savedAt: number; contents: Contents; pictures: Picture[] };

type Header = {
  format: number;
  savedAt: number;
  lock?: { salt: string; iterations: number };
  /** Of the payload. Tells a damaged file from a wrong passphrase. */
  sha256: string;
};

export const toHex = (bytes: Uint8Array) =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
export const fromHex = (hex: string) =>
  Uint8Array.from(hex.match(/../g) ?? [], (pair) => parseInt(pair, 16));
/** Also refuses anything that could reach outside the pictures folder. */
export const isPictureName = (name: string) => /^[A-Za-z0-9][A-Za-z0-9.-]*$/.test(name);

/** Phones can store the same accented letter in two ways. This makes them the same. */
const tidy = (passphrase: string) => passphrase.normalize('NFKC');
export async function makeKey(crypto: Crypto, passphrase: string): Promise<BackupKey> {
  const salt = crypto.randomBytes(16);
  const key = await crypto.deriveKey(tidy(passphrase), salt, KEY_ITERATIONS);
  return { key: toHex(key), salt: toHex(salt), iterations: KEY_ITERATIONS };
}

const join = (...parts: Uint8Array[]) => {
  const whole = new Uint8Array(parts.reduce((size, part) => size + part.length, 0));
  let at = 0;
  for (const part of parts) {
    whole.set(part, at);
    at += part.length;
  }
  return whole;
};
/** What encryption protects: everything in the header that could mislead. */
const protectedHeader = ({ format, savedAt, lock }: Omit<Header, 'sha256'>) =>
  strToU8(JSON.stringify([format, savedAt, lock?.salt, lock?.iterations]));

export async function pack(crypto: Crypto, backup: Backup, key?: BackupKey): Promise<Uint8Array> {
  const { savedAt, contents, pictures } = backup;
  const zip = zipSync({
    [DATA]: [strToU8(JSON.stringify(contents)), { level: 3 }],
    // Pictures are already compressed.
    ...Object.fromEntries(
      pictures.map(({ name, bytes }) => [PICTURES + name, [bytes, { level: 0 }]]),
    ),
  });
  const lock = key && { salt: key.salt, iterations: key.iterations };
  const open = { format: FORMAT, savedAt, ...(lock && { lock }) };
  const payload = key ? await crypto.seal(zip, fromHex(key.key), protectedHeader(open)) : zip;
  const header: Header = { ...open, sha256: toHex(await crypto.sha256(payload)) };
  return join(strToU8(MAGIC), strToU8(`${JSON.stringify(header)}\n`), payload);
}

const isCount = (value: unknown, max = Number.MAX_SAFE_INTEGER): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= max;

function readHeader(file: Uint8Array): { header: Header; payload: Uint8Array } {
  if (strFromU8(file.subarray(0, MAGIC.length), true) !== MAGIC)
    throw new BackupError('notABackup');
  const end = file.indexOf(10, MAGIC.length);
  let header: Partial<Header>;
  try {
    if (end < 0) throw new Error('No header');
    header = JSON.parse(strFromU8(file.subarray(MAGIC.length, end))) as Partial<Header>;
  } catch (error) {
    throw new BackupError('damaged', error);
  }
  const { format, savedAt, lock, sha256 } = header ?? {};
  if (isCount(format) && format > FORMAT) throw new BackupError('newerVersion');
  const lockIsRight =
    lock === undefined ||
    (typeof lock?.salt === 'string' && isCount(lock.iterations, MAX_KEY_ITERATIONS));
  if (format !== FORMAT || !isCount(savedAt) || typeof sha256 !== 'string' || !lockIsRight) {
    throw new BackupError('damaged', 'header');
  }
  return { header: { format, savedAt, lock, sha256 }, payload: file.subarray(end + 1) };
}

/**
 * Reads a file, or explains why it cannot. The contents are still untrusted: `bringUpToDate`
 * checks them next.
 */
export async function unpack(
  crypto: Crypto,
  file: Uint8Array,
  passphrase?: string,
): Promise<Backup & { key?: BackupKey }> {
  const { header, payload } = readHeader(file);
  if (toHex(await crypto.sha256(payload)) !== header.sha256) throw new BackupError('damaged');

  let zip = payload;
  let key: BackupKey | undefined;
  if (header.lock) {
    if (!passphrase) throw new BackupError('needsPassphrase');
    const { salt, iterations } = header.lock;
    const made = await crypto.deriveKey(tidy(passphrase), fromHex(salt), iterations);
    try {
      zip = await crypto.open(payload, made, protectedHeader(header));
    } catch (error) {
      throw new BackupError('wrongPassphrase', error);
    }
    key = { key: toHex(made), salt, iterations };
  }

  try {
    let size = 0;
    const files = unzipSync(zip, {
      filter: ({ originalSize }) => {
        size += originalSize;
        if (size > MAX_UNPACKED_BYTES) throw new Error('Too large');
        return true;
      },
    });
    const data = files[DATA];
    if (!data) throw new Error('No rota in it');
    const pictures = Object.entries(files)
      .filter(([name]) => name !== DATA)
      .map(([path, bytes]) => {
        const name = path.slice(PICTURES.length);
        if (!path.startsWith(PICTURES) || !isPictureName(name))
          throw new Error(`Bad name: ${path}`);
        return { name, bytes };
      });
    const contents = JSON.parse(strFromU8(data)) as Contents;
    return { savedAt: header.savedAt, contents, pictures, ...(key && { key }) };
  } catch (error) {
    throw new BackupError('damaged', error);
  }
}
