import { installTriggers } from '@/db/changes';
import { readContents } from '@/db/contents';
import { migrate } from '@/db/migrations';
import { createStore } from '@/db/store';
import { createBackups } from '@/services/backup/backups';
import { BackupError } from '@/services/backup/errors';
import { fillWithSampleRota } from '@/services/backup/sample-rota.fixtures';
import * as phone from '@/services/calendar/phone';

const PASSPHRASE = 'café 7 blue doors';

/**
 * Moves a large made-up rota from one pretend phone to another, using this phone's real database,
 * encryption and storage. The user's own rota is never opened. Returns what went wrong, if anything.
 */
export async function checkBackups(): Promise<{ problem: string | null; seconds: number }> {
  const started = Date.now();
  const copies = phone.copyFolder('check-copies');
  const pictures = phone.pictureFolder('check-pictures');
  const pretendPhone = () => {
    const sql = phone.openSpare();
    migrate(sql);
    installTriggers(sql);
    const backups = createBackups({
      ...{ sql, copies, pictures, now: Date.now, chosenFile: phone.chosenFile },
      ...{ crypto: phone.phoneCrypto, openSpare: phone.openSpare, openCopy: phone.openCopy },
    });
    return { sql, backups, store: createStore({ sql, now: Date.now }) };
  };
  const old = pretendPhone();
  const fresh = pretendPhone();
  const rota = (from: typeof old) => JSON.stringify(readContents(from.sql));
  const refused = async (file: Uint8Array, passphrase?: string) => {
    try {
      await fresh.backups.open(file, passphrase);
      return 'accepted';
    } catch (error) {
      return error instanceof BackupError ? error.problem : String(error);
    }
  };
  const check = async () => {
    fillWithSampleRota(old.store);
    const empty = rota(fresh);
    // From RFC 7914, so a file made on one phone opens on every other.
    const key = await phone.phoneCrypto.deriveKey(
      'Password',
      new TextEncoder().encode('NaCl'),
      80_000,
    );
    if (key[0] !== 0x4d || key[1] !== 0xdc || key[31] !== 0x56) return 'passphrase';
    for (const passphrase of [null, PASSPHRASE]) {
      await old.backups.setPassphrase(passphrase);
      const file = await old.backups.makeFile();
      const broken = Uint8Array.from(file);
      broken[broken.length - 100]! ^= 1;
      if ((await refused(broken, PASSPHRASE)) !== 'damaged') return 'damaged file';
      if (passphrase && (await refused(file, 'wrong one')) !== 'wrongPassphrase')
        return 'wrong key';
      if (rota(fresh) !== empty && !passphrase) return 'changed too soon';
      const preview = await fresh.backups.open(file, passphrase ?? undefined);
      fresh.backups.restore(preview, passphrase ? 'merge' : 'replace');
      if (rota(fresh) !== rota(old)) return 'not the same after restoring';
    }
    const [copy] = fresh.backups.copies();
    if (!copy) return 'no safety copy';
    fresh.backups.openCopy(copy);
    return null;
  };
  try {
    const problem = await check();
    return { problem, seconds: Math.round((Date.now() - started) / 1000) };
  } finally {
    old.sql.closeSync();
    fresh.sql.closeSync();
    for (const file of copies.list()) copies.remove(file);
  }
}
