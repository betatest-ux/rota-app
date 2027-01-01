import { and, asc, eq, getTableColumns, gte, lte } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/expo-sqlite/driver';
import type { SQLiteTable } from 'drizzle-orm/sqlite-core';
import type { SQLiteDatabase } from 'expo-sqlite';

import * as changes from '@/db/changes';
import { type UserTable, job, shift, shiftType, userTableNames, userTables } from '@/db/schema';
import { createTimesCheck } from '@/db/shift-times';
import type { Sql } from '@/db/sql';

export type Row<T extends UserTable> = (typeof userTables)[T]['$inferSelect'];
/** A whole row. Fields that may be empty can be left out, and are then saved as empty. */
export type NewRow<T extends UserTable> = Omit<(typeof userTables)[T]['$inferInsert'], 'updatedAt'>;

/** Written once for each table. Building it for every row took 20 times longer than saving. */
const upserts = Object.fromEntries(
  userTableNames.map((table) => {
    const columns = Object.entries(getTableColumns(userTables[table] as SQLiteTable));
    const names = columns.map(([, column]) => column.name);
    const sql = `INSERT INTO ${table} (${names.join(', ')})
      VALUES (${names.map(() => '?').join(', ')})
      ON CONFLICT (id) DO UPDATE SET ${names.map((name) => `${name} = excluded.${name}`).join(', ')}`;
    return [table, { columns, sql }];
  }),
);

/** The only way the app reads and writes the rota. */
export function createStore(options: { sql: Sql; now: () => number }) {
  const { sql, now } = options;
  const db = drizzle(sql as SQLiteDatabase);

  const writing = () => {
    if (!changes.isChanging(sql)) throw new Error('Save inside store.change, so it can be undone');
    return changes.changeMark(sql);
  };
  const checkTimes = createTimesCheck();
  const get = <T extends UserTable>(table: T, id: string): Row<T> | undefined => {
    const target: SQLiteTable = userTables[table];
    const rows = db.select().from(target).where(eq(userTables[table].id, id)).all();
    return rows[0] as Row<T> | undefined;
  };

  return {
    db,
    get,
    /** Adds the row, or replaces the one with the same id. */
    save<T extends UserTable>(table: T, row: NewRow<T>): void {
      const given: Record<string, unknown> = { ...row, updatedAt: writing() };
      const { columns, sql: upsert } = upserts[table]!;
      const values = columns.map(([name, column]) => {
        const value = given[name] ?? null;
        if (value === null) return null;
        const stored = column.mapToDriverValue(value) as string | number;
        if (name === 'segments' || name === 'actualSegments') {
          checkTimes('date' in row ? (row.date as string) : null, stored as string);
        }
        return stored;
      });
      sql.runSync(upsert, values);
    },
    remove(table: UserTable, id: string): void {
      writing();
      db.delete(userTables[table] as SQLiteTable)
        .where(eq(userTables[table].id, id))
        .run();
    },

    /** One undoable step. `label` is a key of `t.undo`. */
    change: <T>(label: string, work: () => T): T => changes.change(sql, label, now(), work),
    undo: () => changes.undo(sql, now()),
    redo: () => changes.redo(sql, now()),
    nextUndo: () => changes.nextUndo(sql),
    nextRedo: () => changes.nextRedo(sql),

    jobs: () => db.select().from(job).orderBy(asc(job.position), asc(job.id)).all(),
    shiftTypes: () =>
      db.select().from(shiftType).orderBy(asc(shiftType.position), asc(shiftType.id)).all(),
    /** Includes both dates. A night that starts the day before is not included. */
    shiftsBetween: (from: string, to: string) =>
      db
        .select()
        .from(shift)
        .where(and(gte(shift.date, from), lte(shift.date, to)))
        .orderBy(asc(shift.date), asc(shift.id))
        .all(),
  };
}
export type Store = ReturnType<typeof createStore>;

/** The same id on every phone, so merging two copies never doubles a shift. */
export const patternShiftId = (patternId: string, date: string) => `${patternId}:${date}`;
