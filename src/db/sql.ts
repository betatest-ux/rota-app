import type { SQLiteDatabase } from 'expo-sqlite';

/** The part of expo-sqlite the app uses. Tests provide the same part with Node's own SQLite. */
export type Sql = Pick<
  SQLiteDatabase,
  | 'execSync'
  | 'runSync'
  | 'getAllSync'
  | 'getFirstSync'
  | 'prepareSync'
  | 'isInTransactionSync'
  | 'closeSync'
>;

/** All or nothing. Inside another transaction it simply joins it. */
export function inTransaction<T>(db: Sql, work: () => T): T {
  if (db.isInTransactionSync()) return work();
  // IMMEDIATE takes the write lock now, so it cannot fail half way through for want of one.
  db.execSync('BEGIN IMMEDIATE');
  try {
    const result = work();
    db.execSync('COMMIT');
    return result;
  } catch (error) {
    // SQLite may already have rolled back, for example when the phone is full.
    if (db.isInTransactionSync()) db.execSync('ROLLBACK');
    throw error;
  }
}

export const numberFrom = (db: Sql, query: string): number =>
  Object.values(db.getFirstSync<Record<string, number>>(query) ?? { value: 0 })[0] ?? 0;
