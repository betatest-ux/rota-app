import {
  and,
  asc,
  desc,
  eq,
  getTableColumns,
  gt,
  gte,
  isNull,
  lte,
  max,
  min,
  or,
  sql as raw,
} from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/expo-sqlite/driver';
import type { SQLiteColumn, SQLiteTable } from 'drizzle-orm/sqlite-core';
import type { SQLiteDatabase } from 'expo-sqlite';

import * as changes from '@/db/changes';
import {
  type UserTable,
  appointment,
  attachment,
  job,
  leaveBooking,
  leaveYear,
  pattern,
  patternVersion,
  payPeriod,
  payRule,
  otherRota,
  reminder,
  shift,
  shiftType,
  userTableNames,
  userTables,
} from '@/db/schema';
import { createTimesCheck } from '@/db/shift-times';
import type { Sql } from '@/db/sql';

export type Row<T extends UserTable> = (typeof userTables)[T]['$inferSelect'];
/** A whole row. Fields that may be empty can be left out, and are then saved as empty. */
export type NewRow<T extends UserTable> = Omit<
  (typeof userTables)[T]['$inferInsert'],
  'updatedAt' | 'createdAt' | 'history'
>;

/** What a replaced row keeps or works out for itself. Everything else takes the new value. */
const kept: Record<string, string> = {
  'shift.created_at': 'shift.created_at',
  'shift.history': `CASE WHEN (shift.date, shift.status, shift.segments)
      IS NOT (excluded.date, excluded.status, excluded.segments)
    THEN json_insert(shift.history, '$[#]', json_object('at', excluded.updated_at,
      'date', shift.date, 'status', shift.status, 'segments', json(shift.segments)))
    ELSE shift.history END`,
};

/** Written once for each table. Building it for every row took 20 times longer than saving. */
const upserts = Object.fromEntries(
  userTableNames.map((table) => {
    const columns = Object.entries(getTableColumns(userTables[table] as SQLiteTable));
    const names = columns.map(([, column]) => column.name);
    const sql = `INSERT INTO ${table} (${names.join(', ')})
      VALUES (${names.map(() => '?').join(', ')})
      ON CONFLICT (id) DO UPDATE SET ${names.map((name) => `${name} = ${kept[`${table}.${name}`] ?? `excluded.${name}`}`).join(', ')}`;
    return [table, { columns, sql }];
  }),
);

/** The only way the app reads and writes the rota. */
export function createStore(options: { sql: Sql; now: () => number }) {
  const { sql, now } = options;
  const db = drizzle(sql as SQLiteDatabase);

  let version = 0;
  const listeners = new Set<() => void>();
  /** Tells the screens to read again. */
  const changed = () => {
    version++;
    listeners.forEach((listener) => listener());
  };

  /** The time of the change being made. Asked for once, as a pattern saves hundreds of shifts. */
  let mark: number | null = null;
  const marked =
    <T>(work: () => T) =>
    () => {
      const before = mark;
      mark = changes.changeMark(sql);
      try {
        return work();
      } finally {
        mark = before;
      }
    };
  const writing = () => {
    if (mark !== null) return mark;
    if (!changes.isChanging(sql)) throw new Error('Save inside store.change, so it can be undone');
    return changes.changeMark(sql);
  };
  const checkTimes = createTimesCheck();
  const get = <T extends UserTable>(table: T, id: string): Row<T> | undefined => {
    const target: SQLiteTable = userTables[table];
    const rows = db.select().from(target).where(eq(userTables[table].id, id)).all();
    return rows[0] as Row<T> | undefined;
  };

  // Worked out once. Drawing a month asks for all of these, and building them took most of the time.
  const [from, to] = [raw.placeholder('from'), raw.placeholder('to')];
  const ready = {
    jobs: db.select().from(job).orderBy(asc(job.position), asc(job.id)).prepare(),
    shiftTypes: db
      .select()
      .from(shiftType)
      .orderBy(asc(shiftType.position), asc(shiftType.id))
      .prepare(),
    shiftsBetween: db
      .select()
      .from(shift)
      .where(and(gte(shift.date, from), lte(shift.date, to)))
      .orderBy(asc(shift.date), asc(shift.id))
      .prepare(),
    appointmentsBetween: db
      .select()
      .from(appointment)
      .where(and(lte(appointment.startDate, to), gte(appointment.endDate, from)))
      .orderBy(asc(appointment.startDate), asc(appointment.startTime), asc(appointment.id))
      .prepare(),
  };

  return {
    db,
    get,
    /** Adds the row, or replaces the one with the same id. */
    save<T extends UserTable>(table: T, row: NewRow<T>): void {
      const at = writing();
      const given: Record<string, unknown> = { ...row, updatedAt: at };
      // Only used for a new shift. An old one keeps its own.
      if (table === 'shift') Object.assign(given, { createdAt: at, history: [] });
      const { columns, sql: upsert } = upserts[table]!;
      const values = columns.map(([name, column]) => {
        const value = given[name] ?? column.default ?? null;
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

    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    /** Different after every change. */
    version: () => version,
    changed,

    /** One undoable step. `label` is a key of `t.undo`. */
    change<T>(label: string, work: () => T): T {
      const nested = changes.isChanging(sql);
      const result = changes.change(sql, label, now(), marked(work));
      if (!nested) changed();
      return result;
    },
    /** For what the app does by itself, which undo leaves alone. */
    quietly<T>(work: () => T): T {
      const nested = changes.isChanging(sql);
      const result = changes.changeQuietly(sql, now(), marked(work));
      if (!nested) changed();
      return result;
    },
    undo() {
      const step = changes.undo(sql, now());
      changed();
      return step;
    },
    redo() {
      const step = changes.redo(sql, now());
      changed();
      return step;
    },
    nextUndo: () => changes.nextUndo(sql),
    nextRedo: () => changes.nextRedo(sql),

    jobs: () => ready.jobs.all(),
    shiftTypes: () => ready.shiftTypes.all(),
    /** Includes both dates. A night that starts the day before is not included. */
    shiftsBetween: (from: string, to: string) => ready.shiftsBetween.all({ from, to }),
    /** The date of the first shift in the app. */
    firstShift: () =>
      db
        .select({ date: min(shift.date) })
        .from(shift)
        .all()[0]?.date ?? null,
    /** Every appointment that covers any of the days. */
    appointmentsBetween: (from: string, to: string) => ready.appointmentsBetween.all({ from, to }),
    patterns: () => db.select().from(pattern).orderBy(asc(pattern.name), asc(pattern.id)).all(),
    /** Oldest first. Each lasts until the next one starts. */
    patternVersions: (patternId: string) =>
      db
        .select()
        .from(patternVersion)
        .where(eq(patternVersion.patternId, patternId))
        .orderBy(asc(patternVersion.effectiveFrom), asc(patternVersion.id))
        .all(),
    /** The last day a pattern has been filled in to. */
    patternFilledTo: (patternId: string) =>
      db
        .select({ date: max(shift.patternDate) })
        .from(shift)
        .innerJoin(patternVersion, eq(shift.patternVersionId, patternVersion.id))
        .where(eq(patternVersion.patternId, patternId))
        .all()[0]?.date ?? null,
    /** Shifts a pattern added after a date, left behind when undo took the pattern away. */
    lostPatternShifts: (after: string) =>
      db
        .select({ id: shift.id })
        .from(shift)
        .where(
          and(
            gt(shift.date, after),
            eq(shift.origin, 'pattern'),
            isNull(shift.patternVersionId),
            eq(shift.userEdited, false),
          ),
        )
        .all(),
    /** Every shift of a pattern's own days, whatever has become of it since. */
    patternShiftIds: (patternId: string) =>
      new Set(
        db
          .select({ id: shift.id })
          .from(shift)
          .where(raw`${shift.id} LIKE ${`${patternId}:%`}`)
          .all()
          .map(({ id }) => id),
      ),
    /** A job's pay rules, newest first. */
    payRules: (jobId: string) =>
      db
        .select()
        .from(payRule)
        .where(eq(payRule.jobId, jobId))
        .orderBy(desc(payRule.effectiveFrom), asc(payRule.id))
        .all(),
    /** Time off that touches these days, soonest first. */
    timeOff: (from: string, to: string) =>
      db
        .select()
        .from(leaveBooking)
        .where(and(lte(leaveBooking.startDate, to), gte(leaveBooking.endDate, from)))
        .orderBy(asc(leaveBooking.startDate), asc(leaveBooking.id))
        .all(),
    shiftsOff: (bookingId: string) =>
      db
        .select()
        .from(shift)
        .where(eq(shift.leaveBookingId, bookingId))
        .orderBy(asc(shift.date))
        .all(),
    otherRotas: () =>
      db.select().from(otherRota).orderBy(asc(otherRota.name), asc(otherRota.id)).all(),
    reminders: () => db.select().from(reminder).orderBy(asc(reminder.kind), asc(reminder.id)).all(),
    /** Newest first. */
    leaveYears: (jobId: string) =>
      db
        .select()
        .from(leaveYear)
        .where(eq(leaveYear.jobId, jobId))
        .orderBy(desc(leaveYear.startDate))
        .all(),
    payPeriods: (jobId: string) =>
      db.select().from(payPeriod).where(eq(payPeriod.jobId, jobId)).all(),
    pictures: (shiftId: string) =>
      db
        .select()
        .from(attachment)
        .where(eq(attachment.shiftId, shiftId))
        .orderBy(asc(attachment.addedAt), asc(attachment.id))
        .all(),
    setting: <T>(id: string, otherwise: T): T =>
      (get('setting', id)?.value as T | undefined) ?? otherwise,
    saveSetting(id: string, value: unknown) {
      this.save('setting', { id, value });
    },
    /** Shifts whose note, type, job or workplace has the text in it, newest first. */
    search(text: string, limit = 200) {
      const wanted = text.trim();
      if (wanted === '') return [];
      const like = `%${wanted.replace(/[\\%_]/g, '\\$&')}%`;
      const has = (column: SQLiteColumn) => raw`${column} LIKE ${like} ESCAPE '\\'`;
      return db
        .select({ shift })
        .from(shift)
        .innerJoin(job, eq(shift.jobId, job.id))
        .leftJoin(shiftType, eq(shift.shiftTypeId, shiftType.id))
        .where(
          or(
            ...[shift.note, shiftType.name, shiftType.shortCode, job.name, job.workplace].map(has),
          ),
        )
        .orderBy(desc(shift.date), asc(shift.id))
        .limit(limit)
        .all()
        .map((row) => row.shift);
    },
  };
}
export type Store = ReturnType<typeof createStore>;

/** The same id on every phone, so merging two copies never doubles a shift. */
export const patternShiftId = (patternId: string, date: string) => `${patternId}:${date}`;
