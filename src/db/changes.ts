import { getTableConfig } from 'drizzle-orm/sqlite-core';

import { type UserTable, userTableNames, userTables } from '@/db/schema';
import { type Sql, inTransaction, numberFrom } from '@/db/sql';

/** How many steps back undo can go. Older ones are forgotten. */
export const UNDO_LIMIT = 50;

export const columnsOf = (table: UserTable) =>
  getTableConfig(userTables[table]).columns.map((column) => column.name);

const image = (table: UserTable, row: 'OLD' | 'NEW') =>
  `json_object(${columnsOf(table)
    .map((column) => `'${column}', ${row}.${column}`)
    .join(', ')})`;
const log = (table: UserTable, row: 'OLD' | 'NEW', before: string, after: string) => `
  INSERT INTO change_log (action_id, table_name, row_id, before, after)
  SELECT action_id, '${table}', ${row}.id, ${before}, ${after}
  FROM change_state WHERE action_id IS NOT NULL;`;

export const removeTriggers = (db: Sql) =>
  userTableNames.forEach((table) =>
    db.execSync(`
      DROP TRIGGER IF EXISTS ${table}_added;
      DROP TRIGGER IF EXISTS ${table}_changed;
      DROP TRIGGER IF EXISTS ${table}_removed;`),
  );

/**
 * The database itself records every change, including ones SQLite makes on its own, such as
 * removing a job's shifts with the job. No screen can forget to. Run after every migration.
 */
export function installTriggers(db: Sql): void {
  inTransaction(db, () => {
    removeTriggers(db);
    for (const table of userTableNames) {
      db.execSync(`
        CREATE TRIGGER ${table}_added AFTER INSERT ON ${table} BEGIN
          DELETE FROM deleted_row WHERE table_name = '${table}' AND row_id = NEW.id;
          ${log(table, 'NEW', 'NULL', image(table, 'NEW'))}
        END;
        CREATE TRIGGER ${table}_changed AFTER UPDATE ON ${table} BEGIN
          ${log(table, 'NEW', image(table, 'OLD'), image(table, 'NEW'))}
        END;
        CREATE TRIGGER ${table}_removed AFTER DELETE ON ${table} BEGIN
          INSERT OR REPLACE INTO deleted_row (table_name, row_id, deleted_at)
          SELECT '${table}', OLD.id, at FROM change_state;
          ${log(table, 'OLD', image(table, 'OLD'), 'NULL')}
        END;`);
    }
  });
}

const currentAction = (db: Sql) =>
  db.getFirstSync<{ action_id: number | null }>('SELECT action_id FROM change_state')?.action_id ??
  null;
export const isChanging = (db: Sql) => currentAction(db) !== null;
/** Different after every change, undo and restore. Tells a backup whether it is out of date. */
export const changeMark = (db: Sql) => numberFrom(db, 'SELECT at FROM change_state');

/** A later change always gets a later time, even if the phone's clock has gone back. */
export function nextMark(db: Sql, now: number): number {
  const mark = Math.max(now, changeMark(db) + 1);
  db.runSync('UPDATE change_state SET at = ?', mark);
  return mark;
}

/**
 * Makes one undoable step. Everything inside it is saved together or not at all, and undone
 * together. `label` is a key in src/i18n, for "Undo: ...".
 */
export function change<T>(db: Sql, label: string, now: number, work: () => T): T {
  if (isChanging(db)) return work();
  return inTransaction(db, () => {
    // Doing something new after undoing means there is nothing left to redo.
    db.runSync('DELETE FROM change_action WHERE undone = 1');
    const { id, result } = record(db, label, now, work);
    db.runSync(
      `DELETE FROM change_action WHERE id <= ?
       OR (id = ? AND NOT EXISTS (SELECT 1 FROM change_log WHERE action_id = ?))`,
      id - UNDO_LIMIT,
      id,
      id,
    );
    return result;
  });
}

function record<T>(db: Sql, label: string, now: number, work: () => T): { id: number; result: T } {
  const at = nextMark(db, now);
  const id = db.runSync(
    'INSERT INTO change_action (label, at) VALUES (?, ?)',
    label,
    at,
  ).lastInsertRowId;
  db.runSync('UPDATE change_state SET action_id = ?', id);
  const result = work();
  db.runSync('UPDATE change_state SET action_id = NULL');
  return { id, result };
}

/** For what the app does by itself. Nobody wants to undo that by accident, or lose their redo. */
export function changeQuietly<T>(db: Sql, now: number, work: () => T): T {
  if (isChanging(db)) return work();
  return inTransaction(db, () => {
    const { id, result } = record(db, '', now, work);
    db.runSync('DELETE FROM change_action WHERE id = ?', id);
    return result;
  });
}

export type Step = { id: number; label: string; at: number };
export const nextUndo = (db: Sql) =>
  db.getFirstSync<Step>(
    'SELECT id, label, at FROM change_action WHERE undone = 0 ORDER BY id DESC LIMIT 1',
  );
export const nextRedo = (db: Sql) =>
  db.getFirstSync<Step>(
    'SELECT id, label, at FROM change_action WHERE undone = 1 ORDER BY id LIMIT 1',
  );

/** Puts a row back to how it was, or takes it away again if it was not there. */
function putBack(db: Sql, table: UserTable, id: string, row: string | null, now: number): void {
  if (row === null) {
    db.runSync(`DELETE FROM ${table} WHERE id = ?`, id);
    return;
  }
  const columns = columnsOf(table);
  const values = columns.map((name) =>
    // Putting it back is itself a change, so it must win when merging with an older backup.
    name === 'updated_at' ? String(now) : `json_extract(row, '$.${name}')`,
  );
  db.runSync(
    `INSERT INTO ${table} (${columns.join(', ')})
     SELECT ${values.join(', ')} FROM (SELECT ? AS row) WHERE true
     ON CONFLICT (id) DO UPDATE SET ${columns.map((c) => `${c} = excluded.${c}`).join(', ')}`,
    row,
  );
}

function step(db: Sql, found: Step | null, direction: 'undo' | 'redo', now: number): Step | null {
  if (!found) return null;
  if (isChanging(db)) throw new Error('Cannot undo in the middle of a change');
  inTransaction(db, () => {
    const at = nextMark(db, now);
    // A job and its shifts come back in the order they went, so check the links at the end.
    db.execSync('PRAGMA defer_foreign_keys = ON');
    const undoing = direction === 'undo';
    const entries = db.getAllSync<{ table_name: UserTable; row_id: string; row: string | null }>(
      `SELECT table_name, row_id, ${undoing ? 'before' : 'after'} AS row FROM change_log
       WHERE action_id = ? ORDER BY id ${undoing ? 'DESC' : 'ASC'}`,
      found.id,
    );
    for (const entry of entries) putBack(db, entry.table_name, entry.row_id, entry.row, at);
    db.runSync('UPDATE change_action SET undone = ? WHERE id = ?', undoing ? 1 : 0, found.id);
  });
  return found;
}

export const undo = (db: Sql, now: number) => step(db, nextUndo(db), 'undo', now);
export const redo = (db: Sql, now: number) => step(db, nextRedo(db), 'redo', now);
/** After a restore there is nothing sensible to undo. The copy taken before it is the way back. */
export const forgetChanges = (db: Sql) => db.runSync('DELETE FROM change_action');
