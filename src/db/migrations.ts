import { type Sql, inTransaction, numberFrom } from '@/db/sql';

const date = (name: string) =>
  `${name} GLOB '[0-9][0-9][0-9][0-9]-[01][0-9]-[0-3][0-9]' AND date(${name}) IS ${name}`;
const time = (name: string) => `${name} GLOB '[0-2][0-9]:[0-5][0-9]' AND ${name} < '24:00'`;
const list = (name: string) => `json_valid(${name}) AND json_type(${name}) = 'array'`;
const yesNo = (name: string) => `${name} IN (0, 1)`;
const oneOf = (name: string, ...values: string[]) =>
  `${name} IN (${values.map((v) => `'${v}'`).join(', ')})`;
const stamped = "id TEXT PRIMARY KEY NOT NULL CHECK (id <> ''), updated_at INTEGER NOT NULL";
const ofJob = 'job_id TEXT NOT NULL REFERENCES job (id) ON DELETE CASCADE';

/**
 * One entry for each version, oldest first. Once an entry has reached a user's phone or a backup
 * file it must never change: add a new one. Backups of every age are opened by running these.
 *
 * STRICT tables and CHECKs mean a damaged or hand-edited file is refused by the database itself.
 */
export const migrations: readonly string[] = [
  `
  CREATE TABLE job (
    ${stamped},
    name TEXT NOT NULL,
    employer TEXT,
    workplace TEXT,
    colour TEXT NOT NULL,
    nation TEXT NOT NULL CHECK (${oneOf('nation', 'england', 'wales', 'scotland', 'northern_ireland')}),
    hours TEXT NOT NULL CHECK (${oneOf('hours', 'fixed', 'irregular')}),
    contracted_weekly_minutes INTEGER CHECK (contracted_weekly_minutes BETWEEN 0 AND 10080),
    start_date TEXT CHECK (start_date IS NULL OR ${date('start_date')}),
    end_date TEXT CHECK (end_date IS NULL OR ${date('end_date')}),
    pay_options TEXT NOT NULL CHECK (json_valid(pay_options) AND json_type(pay_options) = 'object'),
    position INTEGER NOT NULL
  ) STRICT;

  CREATE TABLE shift_type (
    ${stamped},
    job_id TEXT REFERENCES job (id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    short_code TEXT NOT NULL,
    colour TEXT NOT NULL,
    icon TEXT,
    segments TEXT NOT NULL CHECK (${list('segments')}),
    position INTEGER NOT NULL,
    hidden INTEGER NOT NULL CHECK (${yesNo('hidden')})
  ) STRICT;

  CREATE TABLE pattern (
    ${stamped},
    ${ofJob},
    name TEXT NOT NULL
  ) STRICT;

  CREATE TABLE pattern_version (
    ${stamped},
    pattern_id TEXT NOT NULL REFERENCES pattern (id) ON DELETE CASCADE,
    effective_from TEXT NOT NULL CHECK (${date('effective_from')}),
    anchor TEXT NOT NULL CHECK (${date('anchor')}),
    cycle TEXT NOT NULL CHECK (${list('cycle')})
  ) STRICT;

  CREATE TABLE leave_booking (
    ${stamped},
    ${ofJob},
    start_date TEXT NOT NULL CHECK (${date('start_date')}),
    end_date TEXT NOT NULL CHECK (${date('end_date')}),
    minutes INTEGER NOT NULL CHECK (minutes >= 0),
    note TEXT,
    CHECK (end_date >= start_date)
  ) STRICT;

  CREATE TABLE shift (
    ${stamped},
    ${ofJob},
    date TEXT NOT NULL CHECK (${date('date')}),
    shift_type_id TEXT REFERENCES shift_type (id) ON DELETE SET NULL,
    status TEXT NOT NULL CHECK (${oneOf('status', 'planned', 'worked', 'swapped', 'cancelled', 'sick', 'leave')}),
    origin TEXT NOT NULL CHECK (${oneOf('origin', 'manual', 'pattern', 'import')}),
    segments TEXT NOT NULL CHECK (${list('segments')} AND json_array_length(segments) > 0),
    actual_segments TEXT CHECK (actual_segments IS NULL OR (${list('actual_segments')} AND json_array_length(actual_segments) > 0)),
    actual_reason TEXT,
    note TEXT,
    pattern_version_id TEXT REFERENCES pattern_version (id) ON DELETE SET NULL,
    pattern_date TEXT CHECK (pattern_date IS NULL OR ${date('pattern_date')}),
    user_edited INTEGER NOT NULL CHECK (${yesNo('user_edited')}),
    leave_booking_id TEXT REFERENCES leave_booking (id) ON DELETE SET NULL
  ) STRICT;
  CREATE INDEX shift_date ON shift (date);
  CREATE INDEX shift_job ON shift (job_id);
  CREATE INDEX shift_shift_type ON shift (shift_type_id);
  CREATE INDEX shift_pattern_version ON shift (pattern_version_id);
  CREATE INDEX shift_leave_booking ON shift (leave_booking_id);

  CREATE TABLE pay_rule (
    ${stamped},
    ${ofJob},
    kind TEXT NOT NULL CHECK (${oneOf('kind', 'base', 'enhancement', 'overtime', 'flat')}),
    name TEXT,
    effective_from TEXT NOT NULL CHECK (${date('effective_from')}),
    effective_to TEXT CHECK (effective_to IS NULL OR ${date('effective_to')}),
    amount INTEGER CHECK (amount >= 0),
    basis_points INTEGER CHECK (basis_points >= 0),
    segment_kinds TEXT NOT NULL CHECK (${list('segment_kinds')}),
    days TEXT NOT NULL CHECK (${list('days')}),
    from_time TEXT CHECK (from_time IS NULL OR ${time('from_time')}),
    to_time TEXT CHECK (to_time IS NULL OR ${time('to_time')}),
    bank_holidays INTEGER NOT NULL CHECK (${yesNo('bank_holidays')}),
    whole_shift INTEGER NOT NULL CHECK (${yesNo('whole_shift')}),
    overtime_per TEXT CHECK (${oneOf('overtime_per', 'day', 'week', 'month', 'pay_period')}),
    overtime_after_minutes INTEGER CHECK (overtime_after_minutes >= 0),
    priority INTEGER NOT NULL,
    CHECK ((amount IS NULL) <> (basis_points IS NULL)),
    CHECK (kind NOT IN ('base', 'flat') OR amount IS NOT NULL),
    CHECK ((kind = 'overtime') = (overtime_per IS NOT NULL AND overtime_after_minutes IS NOT NULL))
  ) STRICT;

  CREATE TABLE pay_period (
    ${stamped},
    ${ofJob},
    start_date TEXT NOT NULL CHECK (${date('start_date')}),
    end_date TEXT NOT NULL CHECK (${date('end_date')}),
    pay_date TEXT CHECK (pay_date IS NULL OR ${date('pay_date')}),
    CHECK (end_date >= start_date)
  ) STRICT;

  CREATE TABLE payslip (
    ${stamped},
    pay_period_id TEXT NOT NULL REFERENCES pay_period (id) ON DELETE CASCADE,
    minutes INTEGER CHECK (minutes >= 0),
    gross INTEGER NOT NULL,
    deductions TEXT NOT NULL CHECK (${list('deductions')}),
    net INTEGER,
    note TEXT
  ) STRICT;

  CREATE TABLE leave_year (
    ${stamped},
    ${ofJob},
    start_date TEXT NOT NULL CHECK (${date('start_date')}),
    end_date TEXT NOT NULL CHECK (${date('end_date')}),
    unit TEXT NOT NULL CHECK (${oneOf('unit', 'hours', 'days')}),
    entitlement_minutes INTEGER CHECK (entitlement_minutes >= 0),
    carried_over_minutes INTEGER NOT NULL CHECK (carried_over_minutes >= 0),
    CHECK (end_date >= start_date)
  ) STRICT;

  CREATE TABLE appointment (
    ${stamped},
    title TEXT NOT NULL,
    start_date TEXT NOT NULL CHECK (${date('start_date')}),
    start_time TEXT CHECK (start_time IS NULL OR ${time('start_time')}),
    end_date TEXT NOT NULL CHECK (${date('end_date')}),
    end_time TEXT CHECK (end_time IS NULL OR ${time('end_time')}),
    colour TEXT NOT NULL,
    icon TEXT,
    note TEXT,
    CHECK (end_date >= start_date),
    CHECK ((start_time IS NULL) = (end_time IS NULL))
  ) STRICT;
  CREATE INDEX appointment_date ON appointment (start_date);

  CREATE TABLE attachment (
    ${stamped},
    shift_id TEXT NOT NULL REFERENCES shift (id) ON DELETE CASCADE,
    file TEXT NOT NULL CHECK (file NOT GLOB '*[^A-Za-z0-9.-]*' AND file NOT GLOB '.*' AND file <> ''),
    added_at INTEGER NOT NULL
  ) STRICT;
  CREATE INDEX attachment_shift ON attachment (shift_id);

  CREATE TABLE setting (
    ${stamped},
    value TEXT NOT NULL CHECK (json_valid(value))
  ) STRICT;

  CREATE TABLE device_state (
    id TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL CHECK (json_valid(value))
  ) STRICT;

  -- What was deleted and when, so that merging an old backup does not bring it back.
  CREATE TABLE deleted_row (
    table_name TEXT NOT NULL,
    row_id TEXT NOT NULL,
    deleted_at INTEGER NOT NULL,
    PRIMARY KEY (table_name, row_id)
  ) STRICT, WITHOUT ROWID;

  -- One row for each thing the user did. Undo works from these.
  CREATE TABLE change_action (
    id INTEGER PRIMARY KEY,
    label TEXT NOT NULL,
    at INTEGER NOT NULL,
    undone INTEGER NOT NULL DEFAULT 0 CHECK (${yesNo('undone')})
  ) STRICT;
  CREATE TABLE change_log (
    id INTEGER PRIMARY KEY,
    action_id INTEGER NOT NULL REFERENCES change_action (id) ON DELETE CASCADE,
    table_name TEXT NOT NULL,
    row_id TEXT NOT NULL,
    before TEXT,
    after TEXT
  ) STRICT;
  CREATE INDEX change_log_action ON change_log (action_id);
  -- What the triggers should record. See src/db/changes.ts.
  CREATE TABLE change_state (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    action_id INTEGER,
    at INTEGER NOT NULL DEFAULT 0
  ) STRICT;
  INSERT INTO change_state (id) VALUES (1);
  `,
  `
  -- What a shift of this type starts as, so that "Annual leave" and "Sick" can be shift types.
  ALTER TABLE shift_type ADD COLUMN status TEXT NOT NULL DEFAULT 'planned'
    CHECK (${oneOf('status', 'planned', 'sick', 'leave')});
  -- When each shift was added, and what it was before each change (PLAN.md section 6.3).
  ALTER TABLE shift ADD COLUMN created_at INTEGER NOT NULL DEFAULT 0;
  UPDATE shift SET created_at = updated_at;
  ALTER TABLE shift ADD COLUMN history TEXT NOT NULL DEFAULT '[]' CHECK (${list('history')});
  `,
  `
  -- A booking can be any time off. Only annual leave comes out of the allowance.
  ALTER TABLE leave_booking ADD COLUMN kind TEXT NOT NULL DEFAULT 'annual'
    CHECK (${oneOf('kind', 'annual', 'sick', 'family', 'unpaid', 'other')});
  `,
  `
  CREATE TABLE reminder (
    ${stamped},
    job_id TEXT REFERENCES job (id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (${oneOf('kind', 'shift', 'appointment', 'payday', 'pay_end')}),
    shift_type_ids TEXT NOT NULL CHECK (${list('shift_type_ids')}),
    lead TEXT NOT NULL CHECK (json_valid(lead) AND json_type(lead) = 'object'),
    loud INTEGER NOT NULL CHECK (${yesNo('loud')}),
    sound TEXT NOT NULL,
    enabled INTEGER NOT NULL CHECK (${yesNo('enabled')})
  ) STRICT;
  `,
  `
  -- When somebody else is at work, to find days off together.
  CREATE TABLE other_rota (
    ${stamped},
    name TEXT NOT NULL,
    snapshot TEXT NOT NULL CHECK (snapshot GLOB 'MSWC[0-9]*')
  ) STRICT;
  `,
];

export const latestVersion = migrations.length;
export const versionOf = (db: Sql) => numberFrom(db, 'PRAGMA user_version');

/** The data was saved by a newer version of the app than this one. */
export class NewerVersionError extends Error {
  override name = 'NewerVersionError';
}

/**
 * Brings the tables up to `target`, all or nothing. `beforeChange` runs only if something will
 * change, so that a copy can be taken first. If it throws, nothing is changed.
 */
export function migrate(
  db: Sql,
  options: { target?: number; beforeChange?: (from: number) => void } = {},
): void {
  const { target = latestVersion, beforeChange } = options;
  const from = versionOf(db);
  if (from > latestVersion) {
    throw new NewerVersionError(`Version ${from} is newer than ${latestVersion}`);
  }
  if (from >= target) return;
  beforeChange?.(from);
  // A migration may have to rebuild a table. That is only possible with this off, and it can only
  // be changed outside a transaction.
  const enforced = numberFrom(db, 'PRAGMA foreign_keys');
  db.execSync('PRAGMA foreign_keys = OFF');
  try {
    inTransaction(db, () => {
      for (const sql of migrations.slice(from, target)) db.execSync(sql);
      if (db.getFirstSync('PRAGMA foreign_key_check')) {
        throw new Error('A migration left a broken link between tables');
      }
      db.execSync(`PRAGMA user_version = ${target}`);
    });
  } finally {
    db.execSync(`PRAGMA foreign_keys = ${enforced}`);
  }
}
