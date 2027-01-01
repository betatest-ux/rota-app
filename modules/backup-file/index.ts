import { requireNativeModule } from 'expo';

/**
 * A file the user chose, perhaps in iCloud Drive or Google Drive, that the app can write to again
 * after a restart. Expo's own file library cannot do this on iPhone (docs/decisions/0006).
 * Errors have the code ERR_NO_ACCESS when the user must choose again, or ERR_NOT_SAVED.
 */
type BackupFileModule = {
  /**
   * Asks where to save the file at `source`, and its name can be changed there. On iPhone the
   * source is moved, not copied. Resolves to null if the user cancels.
   */
  createAsync(source: string, name: string): Promise<{ target: string; name: string } | null>;
  /**
   * Replaces what is in the chosen file, then reads it back to check. Resolves to the target to
   * use next time, which can change.
   */
  writeAsync(target: string, source: string): Promise<string>;
  /** PBKDF2 with HMAC-SHA-256, giving 32 bytes. Salt and result are hex. Too slow in JavaScript. */
  deriveKeyAsync(passphrase: string, salt: string, iterations: number): Promise<string>;
};

export default requireNativeModule<BackupFileModule>('BackupFile');
