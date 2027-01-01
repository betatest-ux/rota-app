/** Each has its own message in src/i18n, so the user knows what to do next. */
export type BackupProblem =
  | 'notABackup'
  | 'damaged'
  | 'newerVersion'
  | 'needsPassphrase'
  | 'wrongPassphrase'
  | 'noCopy'
  | 'noAccess'
  | 'notSaved';

export class BackupError extends Error {
  override name = 'BackupError';
  constructor(
    readonly problem: BackupProblem,
    /** For us, not for the user. */
    detail?: unknown,
  ) {
    super(detail === undefined ? problem : `${problem}: ${String(detail)}`);
  }
}
