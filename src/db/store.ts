import { and, asc, eq, getTableColumns, gte, lte } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/expo-sqlite/driver';
import type { SQLiteTable } from 'drizzle-orm/sqlite-core';
import type { SQLiteDatabase } from 'expo-sqlite';

import * as changes from '@/db/changes';
import { type UserTable, job, shift, shiftType, userTables } from '@/db/schema';
import type { Sql } from '@/db/sql';
import { type SegmentInput, resolveDuty } from '@/domain/shifts/duty';

export type Row<T extends UserTable> = (typeof userTables)[T]['$inferSelect'];
/** A whole row. Fields that may be empty can be left out, and are then saved as empty. */
export type NewRow<T extends UserTable> = Omit<(typeof userTables)[T]['$inferInsert'], 'updatedAt'>;

const check = (date: string, segments: SegmentInput[]) =>
  resolveDuty({ id: '', jobId: '', date, segments });
/** Any ordinary day will do: a shift type has no date of its own. */
const ORDINARY_DAY = '2026-01-05';

/** The only way the app reads and writes the rota. */
export function createStore(options: { sql: Sql; now: () => number }) {
  const { sql, now } = options;
  const db = drizzle(sql as SQLiteDatabase);

  const writing = () => {
    if (!changes.isChanging(sql)) throw new Error('Save inside store.change, so it can be undone');
    return changes.changeMark(sql);
  };
  const checkRow = <T extends UserTable>(table: T, row: NewRow<T>) => {
    if (table === 'shift') {
      const { date, segments, actualSegments } = row as unknown as NewRow<'shift'>;
      check(date, segments);
      if (actualSegments) check(date, actualSegments);
    }
    if (table === 'shift_type')
      check(ORDINARY_DAY, (row as unknown as NewRow<'shift_type'>).segments);
  };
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
      const updatedAt = writing();
      checkRow(table, row);
      const target: SQLiteTable = userTables[table];
      const empty = Object.fromEntries(
        Object.entries(getTableColumns(target))
          .filter(([, column]) => !column.notNull)
          .map(([name]) => [name, null]),
      );
      const values = { ...empty, ...row, updatedAt };
      db.insert(target)
        .values(values)
        .onConflictDoUpdate({ target: userTables[table].id, set: values })
        .run();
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
