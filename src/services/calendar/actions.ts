import type { ShiftStatus } from '@/db/schema';
import { undoLabels } from '@/i18n/en-GB/undo';
import type { NewRow, Row, Store } from '@/db/store';
import { dateOf, dayNumber } from '@/domain/calendar/grid';
import { starterTypeId, type Starter } from '@/domain/calendar/starter';
import { keepBookingRight } from '@/services/leave/leave';

type Shift = Row<'shift'>;
type ShiftType = Row<'shift_type'>;
export type NewId = () => string;
/** Each has its words in `t.undo`. */
export type UndoLabel = keyof typeof undoLabels;

/** What people do to shifts. Each is one step, so one undo puts it all back. */
export function createActions(store: Store, newId: NewId) {
  const change = (label: UndoLabel, work: () => void) => store.change(label, work);
  /** A shift of this type on this day, with the type's own times. */
  const fromType = (type: ShiftType, jobId: string, date: string): NewRow<'shift'> => ({
    id: newId(),
    jobId: type.jobId ?? jobId,
    date,
    shiftTypeId: type.id,
    status: type.status,
    origin: 'manual',
    segments: type.segments,
    userEdited: true,
  });
  /** A pattern would put a deleted shift back, so one of its own is cancelled instead. */
  const takeAway = (shift: Shift) => {
    if (shift.patternVersionId === null) {
      keepBookingRight(store, shift, null);
      store.remove('shift', shift.id);
    } else if (shift.status !== 'cancelled') edit(shift, { status: 'cancelled' });
  };
  const edit = (shift: Shift, changes: Partial<NewRow<'shift'>>) => {
    const after = { ...shift, ...changes, userEdited: true };
    store.save('shift', { ...after, leaveBookingId: keepBookingRight(store, shift, after) });
  };

  return {
    /** Adds the chosen starter types, and can be run again safely. */
    addStarters(chosen: Starter[], names: (starter: Starter) => { name: string; code: string }) {
      change('setUp', () =>
        chosen.forEach((starter, position) => {
          // Somebody may have changed theirs already.
          if (store.get('shift_type', starterTypeId(starter.id))) return;
          const { name, code } = names(starter);
          const { colour, icon, status, segments } = starter;
          store.save('shift_type', {
            ...{ id: starterTypeId(starter.id), name, shortCode: code, colour, icon, status },
            ...{ segments, position, hidden: false },
          });
        }),
      );
    },

    /**
     * One tap in paint mode. Painting the same type twice takes it away again. Painting leave or
     * sickness over a planned shift marks that shift, because it is the shift you will miss.
     */
    paint(type: ShiftType, jobId: string, date: string) {
      const job = type.jobId ?? jobId;
      const own = store.shiftsBetween(date, date).filter((shift) => shift.jobId === job);
      change('paint', () => {
        if (type.status !== 'planned') {
          const marked = own.filter((shift) => shift.status === type.status);
          const planned = own.filter((shift) => shift.status === 'planned');
          if (marked.length > 0) {
            marked.forEach((shift) =>
              shift.shiftTypeId === type.id ? takeAway(shift) : edit(shift, { status: 'planned' }),
            );
          } else if (planned.length > 0) {
            planned.forEach((shift) => edit(shift, { status: type.status }));
          } else store.save('shift', fromType(type, jobId, date));
          return;
        }
        const same = own.find(
          (shift) => shift.shiftTypeId === type.id && shift.status !== 'cancelled',
        );
        // Somebody who painted over a shift they had taken off wants that one back.
        const taken = own.find(
          (shift) => shift.shiftTypeId === type.id && shift.patternVersionId !== null,
        );
        if (same) takeAway(same);
        else if (taken) edit(taken, { status: 'planned' });
        else store.save('shift', fromType(type, jobId, date));
      });
    },

    rubOut(dates: string[]) {
      change('remove', () =>
        dates.forEach((date) => store.shiftsBetween(date, date).forEach(takeAway)),
      );
    },
    remove(shift: Shift) {
      change('remove', () => takeAway(shift));
    },

    setStatus(shifts: Shift[], status: ShiftStatus) {
      change('status', () => shifts.forEach((shift) => edit(shift, { status })));
    },
    setType(shifts: Shift[], type: ShiftType) {
      change('edit', () =>
        shifts.forEach((shift) =>
          edit(shift, {
            shiftTypeId: type.id,
            segments: type.segments,
            status: type.status,
            jobId: type.jobId ?? shift.jobId,
            actualSegments: null,
            actualReason: null,
          }),
        ),
      );
    },

    /**
     * Copies the shifts on some days to other days, keeping the gaps between them. `to` is where
     * the first day goes. Notes, pictures and what really happened stay with the originals.
     * Returns how many were added.
     */
    copyDays(dates: string[], to: string): number {
      const days = dates.map(dayNumber);
      const move = dayNumber(to) - Math.min(...days);
      const shifts = dates
        .flatMap((date) => store.shiftsBetween(date, date))
        .filter((shift) => shift.status === 'planned' || shift.status === 'worked');
      change('copy', () =>
        shifts.forEach(({ jobId, date, shiftTypeId, segments }) =>
          store.save('shift', {
            ...{ id: newId(), jobId, date: dateOf(dayNumber(date) + move), shiftTypeId, segments },
            ...{ status: 'planned', origin: 'manual', userEdited: true },
          }),
        ),
      );
      return shifts.length;
    },

    /** Saves a shift with the pictures it should have, as one step. */
    saveShift(row: NewRow<'shift'>, pictures: { id: string; file: string; addedAt: number }[]) {
      const before = store.pictures(row.id);
      const wanted = new Set(pictures.map(({ id }) => id));
      change(store.get('shift', row.id) ? 'edit' : 'add', () => {
        const leaveBookingId = keepBookingRight(store, store.get('shift', row.id), row);
        store.save('shift', { ...row, leaveBookingId, userEdited: true });
        before.forEach(({ id }) => wanted.has(id) || store.remove('attachment', id));
        pictures
          .filter(({ id }) => !before.some((old) => old.id === id))
          .forEach((picture) => store.save('attachment', { ...picture, shiftId: row.id }));
      });
    },
    /** Moves a row up or down a list that the user puts in order. */
    move(table: 'job' | 'shift_type', id: string, by: 1 | -1) {
      const rows = table === 'job' ? store.jobs() : store.shiftTypes();
      const at = rows.findIndex((row) => row.id === id);
      const other = rows[at + by];
      const row = rows[at];
      if (!row || !other) return;
      [rows[at], rows[at + by]] = [other, row];
      change('order', () =>
        rows.forEach(
          (each, position) =>
            each.position !== position &&
            store.save(table, { ...each, position } as NewRow<typeof table>),
        ),
      );
    },
    newId,
  };
}
export type Actions = ReturnType<typeof createActions>;
