import { DatabaseSync, type SQLInputValue } from 'node:sqlite';

import { installTriggers } from '@/db/changes';
import { migrate } from '@/db/migrations';
import type { Sql } from '@/db/sql';

/** The same calls as expo-sqlite, on the SQLite built into Node, so tests use a real database. */
export function openNodeSqlite(path = ':memory:'): Sql {
  const db = new DatabaseSync(path);
  type Params = SQLInputValue[] | [SQLInputValue[]];
  const flat = (params: Params) => params.flat() as SQLInputValue[];
  const plain = <T>(row: unknown) => (row ? ({ ...(row as object) } as T) : null);
  return {
    execSync: (sql: string) => db.exec(sql),
    runSync: (sql: string, ...params: Params) => {
      const { changes, lastInsertRowid } = db.prepare(sql).run(...flat(params));
      return { changes: Number(changes), lastInsertRowId: Number(lastInsertRowid) };
    },
    getAllSync: <T>(sql: string, ...params: Params) =>
      db
        .prepare(sql)
        .all(...flat(params))
        .map((row) => plain<T>(row)!),
    getFirstSync: <T>(sql: string, ...params: Params) =>
      plain<T>(db.prepare(sql).get(...flat(params))),
    isInTransactionSync: () => db.isTransaction,
    closeSync: () => db.close(),
    prepareSync: (sql: string) => ({
      executeSync: (...params: Params) => {
        const statement = db.prepare(sql);
        if (statement.columns().length > 0) {
          const rows = statement.all(...flat(params)).map((row) => plain(row));
          return { getAllSync: () => rows, getFirstSync: () => rows[0] ?? null };
        }
        const { changes, lastInsertRowid } = statement.run(...flat(params));
        return { changes: Number(changes), lastInsertRowId: Number(lastInsertRowid) };
      },
      executeForRawResultSync: (...params: Params) => {
        const statement = db.prepare(sql);
        statement.setReturnArrays(true);
        const rows = statement.all(...flat(params));
        return { getAllSync: () => rows, getFirstSync: () => rows[0] ?? null };
      },
    }),
  } as unknown as Sql;
}

/** Ready to use, as the app would open it. */
export function openTestCalendar(path?: string): Sql {
  const db = openNodeSqlite(path);
  db.execSync('PRAGMA foreign_keys = ON');
  migrate(db);
  installTriggers(db);
  return db;
}
