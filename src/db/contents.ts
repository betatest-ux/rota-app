import { installTriggers, forgetChanges, nextMark, removeTriggers } from '@/db/changes';
import { NewerVersionError, latestVersion, migrate, versionOf } from '@/db/migrations';
import { userTableNames } from '@/db/schema';
import { type Sql, inTransaction } from '@/db/sql';
import { resolveDuty, type SegmentInput } from '@/domain/shifts/duty';

export type Value = string | number | null;
export type TableContents = { columns: string[]; rows: Value[][] };
/** Everything the user has entered, as plain data. `version` is the tables' version. */
export type Contents = { version: number; tables: Record<string, TableContents> };

/** Names a file may fill in. Anything about this phone or about undo is refused. */
const portable = (table: string) =>
  !/^(sqlite_|change_)/.test(table) && table !== 'device_state' && table !== 'probe';
const columnNames = (db: Sql, table: string) =>
  db
    .getAllSync<{ name: string }>('SELECT name FROM pragma_table_info(?) ORDER BY cid', table)
    .map((column) => column.name);

const portableTables = (db: Sql) =>
  db
    .getAllSync<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
    )
    .map((table) => table.name)
    .filter(portable);

/**
 * Every row of a database of any version, changing nothing in it. The order is fixed, so two
 * copies of the same rota give the same answer.
 */
export function readContents(db: Sql): Contents {
  const tables: Contents['tables'] = {};
  for (const table of portableTables(db)) {
    const columns = columnNames(db, table);
    const order = table === 'deleted_row' ? 'table_name, row_id' : 'id';
    // SQLite builds the text itself, which is far quicker than fetching each value.
    const found = db.getFirstSync<{ rows: string }>(
      `SELECT json_group_array(json_array(${columns.join(', ')}) ORDER BY ${order}) AS rows
       FROM ${table}`,
    );
    tables[table] = { columns, rows: JSON.parse(found?.rows ?? '[]') as Value[][] };
  }
  return { version: versionOf(db), tables };
}

export type Summary = { shifts: number; jobs: number; lastChangedAt: number | null };
const latestChange = (contents: Contents) => {
  let latest = 0;
  for (const { columns, rows } of Object.values(contents.tables)) {
    const at = Math.max(columns.indexOf('updated_at'), columns.indexOf('deleted_at'));
    for (const row of rows) latest = Math.max(latest, row[at] as number);
  }
  return latest;
};
export const summarise = (contents: Contents): Summary => ({
  shifts: contents.tables.shift!.rows.length,
  jobs: contents.tables.job!.rows.length,
  lastChangedAt: latestChange(contents) || null,
});

/** Fills empty tables. Throws, and the caller's transaction undoes it all, if anything is wrong. */
function fill(db: Sql, contents: Contents): void {
  const missing = portableTables(db).find((table) => !(table in contents.tables));
  if (missing) throw new Error(`Table missing: ${missing}`);
  for (const [table, { columns, rows }] of Object.entries(contents.tables)) {
    const known = portable(table) ? columnNames(db, table) : [];
    if (known.length === 0) throw new Error(`Unknown table: ${table}`);
    const unknown = columns.find((column) => !known.includes(column));
    if (unknown !== undefined || new Set(columns).size !== columns.length) {
      throw new Error(`Unknown or repeated column in ${table}: ${unknown}`);
    }
    if (rows.some((row) => row.length !== columns.length)) {
      throw new Error(`A row in ${table} has the wrong number of values`);
    }
    db.runSync(
      `INSERT INTO ${table} (${columns.join(', ')})
       SELECT ${columns.map((_, i) => `json_extract(value, '$[${i}]')`).join(', ')}
       FROM json_each(?)`,
      JSON.stringify(rows),
    );
  }
  if (db.getFirstSync('PRAGMA foreign_key_check')) {
    throw new Error('Something in it points to something that is missing');
  }
}

/** The database checks each value. This checks that each shift makes sense to the rules engine. */
function checkShifts(db: Sql): void {
  const shifts = db.getAllSync<{ date: string; segments: string; actual: string | null }>(
    'SELECT DISTINCT date, segments, actual_segments AS actual FROM shift',
  );
  for (const { date, segments, actual } of shifts) {
    for (const parts of actual === null ? [segments] : [segments, actual]) {
      const duty = { id: '', jobId: '', date, segments: JSON.parse(parts) as SegmentInput[] };
      resolveDuty(duty);
    }
  }
}

/**
 * Checks untrusted contents of any age by loading them into an empty spare database, and brings
 * them up to date. Nothing of the user's is touched. Throws if they are not completely right.
 */
export function bringUpToDate(spare: Sql, contents: Contents): Contents {
  const { version } = contents;
  if (!Number.isInteger(version) || version < 1) throw new Error(`Not a version: ${version}`);
  if (version > latestVersion) throw new NewerVersionError(`Version ${version}`);
  migrate(spare, { target: version });
  spare.execSync('PRAGMA foreign_keys = OFF');
  inTransaction(spare, () => fill(spare, contents));
  migrate(spare);
  checkShifts(spare);
  return readContents(spare);
}

/** Swaps everything for `contents`, all or nothing. Take a copy first. */
export function replaceContents(db: Sql, contents: Contents, now: number): void {
  inTransaction(db, () => {
    db.execSync('PRAGMA defer_foreign_keys = ON');
    // Otherwise every row would be noted as deleted, and a later merge would delete it again.
    removeTriggers(db);
    for (const table of ['deleted_row', ...[...userTableNames].reverse()]) {
      db.execSync(`DELETE FROM ${table}`);
    }
    fill(db, contents);
    installTriggers(db);
    forgetChanges(db);
    // Later edits must count as newer than anything restored, whatever the other phone's clock said.
    nextMark(db, Math.max(now, latestChange(contents)));
  });
}
