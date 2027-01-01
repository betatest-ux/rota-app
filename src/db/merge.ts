import { getTableConfig } from 'drizzle-orm/sqlite-core';

import type { Contents, Value } from '@/db/contents';
import { type UserTable, userTableNames, userTables } from '@/db/schema';

type Cells = Record<string, Value>;
type Rows = Map<string, Cells>;
type Side = { rows: Record<UserTable, Rows>; deleted: Map<string, number> };
export type Difference = { added: number; changed: number; removed: number };
export type Comparison = Record<UserTable, Difference>;

const deletionKey = (table: string, id: string) => JSON.stringify([table, id]);
const time = (row: Cells) => row.updated_at as number;
const same = (a: Cells, b: Cells) => Object.keys(a).every((column) => a[column] === b[column]);

function read(contents: Contents): Side {
  const cells = (table: string) => {
    const { columns, rows } = contents.tables[table]!;
    return rows.map((row): Cells => Object.fromEntries(columns.map((c, i) => [c, row[i]!])));
  };
  const rows = Object.fromEntries(
    userTableNames.map((table) => [table, new Map(cells(table).map((r) => [r.id as string, r]))]),
  ) as Side['rows'];
  const deleted = new Map(
    cells('deleted_row').map((r) => [
      deletionKey(r.table_name as string, r.row_id as string),
      r.deleted_at as number,
    ]),
  );
  return { rows, deleted };
}

const links = Object.fromEntries(
  userTableNames.map((table) => [
    table,
    getTableConfig(userTables[table]).foreignKeys.map((key) => {
      const { columns, foreignTable } = key.reference();
      return { column: columns[0]!.name, parent: getTableConfig(foreignTable).name as UserTable };
    }),
  ]),
) as Record<UserTable, { column: string; parent: UserTable }[]>;

function compare(before: Side, after: Side): Comparison {
  return Object.fromEntries(
    userTableNames.map((table) => {
      const old = before.rows[table];
      const now = after.rows[table];
      const ids = [...now.keys()];
      return [
        table,
        {
          added: ids.filter((id) => !old.has(id)).length,
          changed: ids.filter((id) => old.has(id) && !same(old.get(id)!, now.get(id)!)).length,
          removed: [...old.keys()].filter((id) => !now.has(id)).length,
        },
      ];
    }),
  ) as Comparison;
}
/** What would be different if `after` took the place of `before`. Both must be up to date. */
export const compareContents = (before: Contents, after: Contents) =>
  compare(read(before), read(after));

/**
 * Joins two copies of a rota. For each thing, the latest change wins, and deleting counts as a
 * change. On a tie, this phone wins. Both must be up to date.
 */
export function mergeContents(
  mine: Contents,
  theirs: Contents,
): { contents: Contents; comparison: Comparison } {
  const [a, b] = [read(mine), read(theirs)];
  const merged: Side = { rows: {} as Side['rows'], deleted: new Map() };
  const waiting: { table: UserTable; row: Cells }[] = [];

  for (const table of userTableNames) {
    merged.rows[table] = new Map();
    for (const id of new Set([...a.rows[table].keys(), ...b.rows[table].keys()])) {
      const mineNow = a.rows[table].get(id);
      const theirsNow = b.rows[table].get(id);
      const row =
        mineNow && (!theirsNow || time(mineNow) >= time(theirsNow)) ? mineNow : theirsNow!;
      const key = deletionKey(table, id);
      const deletedAt = Math.max(a.deleted.get(key) ?? 0, b.deleted.get(key) ?? 0);
      if (deletedAt > time(row)) continue;
      merged.rows[table].set(id, row);
      waiting.push({ table, row });
    }
  }
  // One phone may have deleted a job after the other added a shift to it. Losing a shift is worse
  // than keeping a job, so bring back whatever a kept row needs.
  for (let next = waiting.pop(); next; next = waiting.pop()) {
    for (const { column, parent } of links[next.table]) {
      const id = next.row[column] as string | null;
      if (id === null || merged.rows[parent].has(id)) continue;
      const row = a.rows[parent].get(id) ?? b.rows[parent].get(id)!;
      merged.rows[parent].set(id, row);
      waiting.push({ table: parent, row });
    }
  }
  for (const [key, at] of [...a.deleted, ...b.deleted]) {
    const [table, id] = JSON.parse(key) as [UserTable, string];
    if (merged.rows[table]?.has(id)) continue;
    merged.deleted.set(key, Math.max(at, merged.deleted.get(key) ?? 0));
  }

  const tables: Contents['tables'] = {};
  for (const table of userTableNames) {
    const { columns } = mine.tables[table]!;
    const rows = [...merged.rows[table].values()].map((row) => columns.map((c) => row[c]!));
    tables[table] = { columns, rows };
  }
  tables.deleted_row = {
    columns: ['table_name', 'row_id', 'deleted_at'],
    rows: [...merged.deleted].map(([key, at]) => [...(JSON.parse(key) as [string, string]), at]),
  };
  return { contents: { version: mine.version, tables }, comparison: compare(a, merged) };
}
