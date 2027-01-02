import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import type { PayTerms } from '@/domain/pay/gross';
import type { Cycle } from '@/domain/patterns/pattern';
import type { Lead } from '@/domain/reminders/plan';
import type { SegmentInput, SegmentKind } from '@/domain/shifts/duty';
import type { Payday } from '@/domain/time/paydays';
import type { PeriodRule } from '@/domain/time/periods';
import type { Nation } from '@/rules';

/*
 * These types must match src/db/migrations.ts, which creates the tables. A test compares the two.
 *
 * Rules for every table the user's data lives in:
 * - `id` is text and unique across phones, so that two copies of a rota can be merged.
 * - Two phones can make the same thing separately. Give it an id they would both choose, such as
 *   `patternId:date`, and never add another unique column: a merge would fail on it.
 * - `updatedAt` is milliseconds since 1970. When merging, the newest change wins.
 * - Dates are `2027-01-31` and times `22:00`, in London time. Money is ten-thousandths of a pound.
 */
const stamped = { id: text('id').primaryKey(), updatedAt: integer('updated_at').notNull() };
const yesNo = (name: string) => integer(name, { mode: 'boolean' });
const json = <T>(name: string) => text(name, { mode: 'json' }).$type<T>();

export type PayOptions = Pick<
  PayTerms,
  'hourly' | 'suitableSleepingFacilities' | 'combine' | 'clockChangePay'
> & {
  /** When pay periods start and how long they are. Left out until the user says. */
  period?: PeriodRule;
  payday?: Payday;
  /**
   * Left out means leave is paid when it is taken, and estimated at the hourly rate. Rolled up
   * means a share is added to every payslip instead.
   */
  holidayPay?: 'taken' | 'rolled_up' | 'none';
  /** When the leave year starts. Left out until the user says. */
  leave?: { startMonth: number; startDay: number; daysPerWeek?: number };
};

export const job = sqliteTable('job', {
  ...stamped,
  name: text('name').notNull(),
  employer: text('employer'),
  workplace: text('workplace'),
  colour: text('colour').notNull(),
  nation: text('nation').$type<Nation>().notNull(),
  hours: text('hours').$type<'fixed' | 'irregular'>().notNull(),
  contractedWeeklyMinutes: integer('contracted_weekly_minutes'),
  startDate: text('start_date'),
  endDate: text('end_date'),
  /** How this job pays, apart from the rates themselves, which are in `pay_rule`. */
  payOptions: json<PayOptions>('pay_options').notNull(),
  position: integer('position').notNull(),
});

export const shiftType = sqliteTable('shift_type', {
  ...stamped,
  /** Empty when the type can be used in any job. */
  jobId: text('job_id').references(() => job.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  shortCode: text('short_code').notNull(),
  colour: text('colour').notNull(),
  icon: text('icon'),
  segments: json<SegmentInput[]>('segments').notNull(),
  position: integer('position').notNull(),
  hidden: yesNo('hidden').notNull(),
  /** What a shift of this type starts as. */
  status: text('status').$type<'planned' | 'sick' | 'leave'>().notNull().default('planned'),
});

export const pattern = sqliteTable('pattern', {
  ...stamped,
  jobId: text('job_id')
    .notNull()
    .references(() => job.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
});

/** A version applies from its date until the next version's date, so two can never overlap. */
export const patternVersion = sqliteTable('pattern_version', {
  ...stamped,
  patternId: text('pattern_id')
    .notNull()
    .references(() => pattern.id, { onDelete: 'cascade' }),
  effectiveFrom: text('effective_from').notNull(),
  /** A date that is day 1 of the cycle. */
  anchor: text('anchor').notNull(),
  /** Shift type ids, or null for a day off. An empty list ends the pattern. */
  cycle: json<Cycle>('cycle').notNull(),
});

/** Only annual leave comes out of the allowance. Family is maternity, paternity and so on. */
export type TimeOff = 'annual' | 'sick' | 'family' | 'unpaid' | 'other';
export const leaveBooking = sqliteTable('leave_booking', {
  ...stamped,
  jobId: text('job_id')
    .notNull()
    .references(() => job.id, { onDelete: 'cascade' }),
  startDate: text('start_date').notNull(),
  endDate: text('end_date').notNull(),
  minutes: integer('minutes').notNull(),
  note: text('note'),
  kind: text('kind').$type<TimeOff>().notNull().default('annual'),
});

export type ShiftStatus = 'planned' | 'worked' | 'swapped' | 'cancelled' | 'sick' | 'leave';
/** What a shift was until `at`, when it was moved, given other times or changed status. */
export type PastShift = {
  at: number;
  date: string;
  status: ShiftStatus;
  segments: SegmentInput[];
};

export const shift = sqliteTable(
  'shift',
  {
    ...stamped,
    jobId: text('job_id')
      .notNull()
      .references(() => job.id, { onDelete: 'cascade' }),
    date: text('date').notNull(),
    shiftTypeId: text('shift_type_id').references(() => shiftType.id, { onDelete: 'set null' }),
    status: text('status').$type<ShiftStatus>().notNull(),
    origin: text('origin').$type<'manual' | 'pattern' | 'import'>().notNull(),
    /** What was planned. Whole duties stay together, so undo and merge can never split one. */
    segments: json<SegmentInput[]>('segments').notNull(),
    /** What happened, if it differed. */
    actualSegments: json<SegmentInput[]>('actual_segments'),
    actualReason: text('actual_reason'),
    note: text('note'),
    patternVersionId: text('pattern_version_id').references(() => patternVersion.id, {
      onDelete: 'set null',
    }),
    /** The day of the pattern it fills, even if the user has since moved it to another date. */
    patternDate: text('pattern_date'),
    /** A pattern change leaves this shift alone. */
    userEdited: yesNo('user_edited').notNull(),
    leaveBookingId: text('leave_booking_id').references(() => leaveBooking.id, {
      onDelete: 'set null',
    }),
    /** Both are filled in by the store. Screens only read them. */
    createdAt: integer('created_at').notNull().default(0),
    history: json<PastShift[]>('history').notNull().default([]),
  },
  (table) => [index('shift_date').on(table.date)],
);

export const payRule = sqliteTable('pay_rule', {
  ...stamped,
  jobId: text('job_id')
    .notNull()
    .references(() => job.id, { onDelete: 'cascade' }),
  kind: text('kind').$type<'base' | 'enhancement' | 'overtime' | 'flat'>().notNull(),
  name: text('name'),
  effectiveFrom: text('effective_from').notNull(),
  effectiveTo: text('effective_to'),
  /** Exactly one of `amount` and `basisPoints` is set. */
  amount: integer('amount'),
  basisPoints: integer('basis_points'),
  /** Empty means every kind. For a flat payment, empty means once for the whole shift. */
  segmentKinds: json<SegmentKind[]>('segment_kinds').notNull(),
  /** 0 is Monday. Empty means every day. */
  days: json<number[]>('days').notNull(),
  fromTime: text('from_time'),
  toTime: text('to_time'),
  bankHolidays: yesNo('bank_holidays').notNull(),
  wholeShift: yesNo('whole_shift').notNull(),
  overtimePer: text('overtime_per').$type<'day' | 'week' | 'month' | 'pay_period'>(),
  overtimeAfterMinutes: integer('overtime_after_minutes'),
  priority: integer('priority').notNull(),
});

export const payPeriod = sqliteTable('pay_period', {
  ...stamped,
  jobId: text('job_id')
    .notNull()
    .references(() => job.id, { onDelete: 'cascade' }),
  startDate: text('start_date').notNull(),
  endDate: text('end_date').notNull(),
  payDate: text('pay_date'),
});

export const payslip = sqliteTable('payslip', {
  ...stamped,
  payPeriodId: text('pay_period_id')
    .notNull()
    .references(() => payPeriod.id, { onDelete: 'cascade' }),
  minutes: integer('minutes'),
  gross: integer('gross').notNull(),
  deductions: json<{ name: string; amount: number }[]>('deductions').notNull(),
  net: integer('net'),
  note: text('note'),
});

export const leaveYear = sqliteTable('leave_year', {
  ...stamped,
  jobId: text('job_id')
    .notNull()
    .references(() => job.id, { onDelete: 'cascade' }),
  startDate: text('start_date').notNull(),
  endDate: text('end_date').notNull(),
  unit: text('unit').$type<'hours' | 'days'>().notNull(),
  /** Empty means the app works it out. */
  entitlementMinutes: integer('entitlement_minutes'),
  carriedOverMinutes: integer('carried_over_minutes').notNull(),
});

export const appointment = sqliteTable(
  'appointment',
  {
    ...stamped,
    title: text('title').notNull(),
    startDate: text('start_date').notNull(),
    /** Empty for an all-day event. */
    startTime: text('start_time'),
    endDate: text('end_date').notNull(),
    endTime: text('end_time'),
    colour: text('colour').notNull(),
    icon: text('icon'),
    note: text('note'),
  },
  (table) => [index('appointment_date').on(table.startDate)],
);

export const attachment = sqliteTable(
  'attachment',
  {
    ...stamped,
    shiftId: text('shift_id')
      .notNull()
      .references(() => shift.id, { onDelete: 'cascade' }),
    /** A file name in the pictures folder, never a path. */
    file: text('file').notNull(),
    addedAt: integer('added_at').notNull(),
  },
  (table) => [index('attachment_shift').on(table.shiftId)],
);

export type ReminderKind = 'shift' | 'appointment' | 'payday' | 'pay_end';
export type ReminderSound = 'phone' | 'chime' | 'bells' | 'beeps';
export const reminder = sqliteTable('reminder', {
  ...stamped,
  /** Empty for every job. */
  jobId: text('job_id').references(() => job.id, { onDelete: 'cascade' }),
  kind: text('kind').$type<ReminderKind>().notNull(),
  /** An empty list means every shift. */
  shiftTypeIds: json<string[]>('shift_type_ids').notNull(),
  lead: json<Lead>('lead').notNull(),
  /** Rings like an alarm clock, even on silent where the phone allows it. */
  loud: yesNo('loud').notNull(),
  sound: text('sound').$type<ReminderSound>().notNull(),
  enabled: yesNo('enabled').notNull(),
});

/** When somebody else is at work, to find days off together. Nothing else about them is known. */
export const otherRota = sqliteTable('other_rota', {
  ...stamped,
  name: text('name').notNull(),
  /** As it was sent. See `src/domain/share/snapshot.ts`. */
  snapshot: text('snapshot').notNull(),
});

/** Choices that belong to the user and should follow them to a new phone. */
export const setting = sqliteTable('setting', {
  ...stamped,
  value: json<unknown>('value').notNull(),
});

/** Everything in a backup, with each table after the ones it points to. */
export const userTables = {
  job,
  shift_type: shiftType,
  pattern,
  pattern_version: patternVersion,
  leave_booking: leaveBooking,
  shift,
  pay_rule: payRule,
  pay_period: payPeriod,
  payslip,
  leave_year: leaveYear,
  appointment,
  attachment,
  reminder,
  other_rota: otherRota,
  setting,
} as const;
export type UserTable = keyof typeof userTables;
export const userTableNames = Object.keys(userTables) as UserTable[];

/** Facts about this phone only. Never backed up to a file, merged or undone. */
export const deviceState = sqliteTable('device_state', {
  id: text('id').primaryKey(),
  value: json<unknown>('value').notNull(),
});
