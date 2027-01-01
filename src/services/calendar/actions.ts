import type { ShiftStatus } from '@/db/schema';
import type { NewRow, Row, Store } from '@/db/store';
import { dateOf, dayNumber } from '@/domain/calendar/grid';
import { starterTypeId, type Starter } from '@/domain/calendar/starter';

type Shift = Row<'shift'>;
type ShiftType = Row<'shift_type'>;
export type NewId = () => string;

/** What people do to shifts. Each is one step, so one undo puts it all back. */
export function createActions(store: Store, newId: NewId) {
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
    if (shift.patternVersionId === null) store.remove('shift', shift.id);
    else store.save('shift', { ...shift, status: 'cancelled', userEdited: true });
  };
  const edit = (shift: Shift, changes: Partial<NewRow<'shift'>>) =>
    store.save('shift', { ...shift, ...changes, userEdited: true });

  return {
    /** Adds the chosen starter types, and can be run again safely. */
    addStarters(chosen: Starter[], names: (starter: Starter) => { name: string; code: string }) {
      store.change('setUp', () =>
        chosen.forEach((starter, position) => {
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
      store.change('paint', () => {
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
        if (same) takeAway(same);
        else store.save('shift', fromType(type, jobId, date));
      });
    },

    rubOut(dates: string[]) {
      store.change('remove', () =>
        dates.forEach((date) => store.shiftsBetween(date, date).forEach(takeAway)),
      );
    },
    remove(shift: Shift) {
      store.change('remove', () => takeAway(shift));
    },

    setStatus(shifts: Shift[], status: ShiftStatus) {
      store.change('status', () => shifts.forEach((shift) => edit(shift, { status })));
    },
    setType(shifts: Shift[], type: ShiftType) {
      store.change('edit', () =>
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
     * Copies shifts to other days, keeping the gaps between them. Notes, pictures and what really
     * happened stay with the originals. Returns how many were added.
     */
    copyDays(from: string, days: number, to: string): number {
      const shifts = store
        .shiftsBetween(from, dateOf(dayNumber(from) + days - 1))
        .filter((shift) => shift.status === 'planned' || shift.status === 'worked');
      const move = dayNumber(to) - dayNumber(from);
      store.change('copy', () =>
        shifts.forEach((shift) =>
          store.save('shift', {
            id: newId(),
            jobId: shift.jobId,
            date: dateOf(dayNumber(shift.date) + move),
            shiftTypeId: shift.shiftTypeId,
            status: 'planned',
            origin: 'manual',
            segments: shift.segments,
            userEdited: true,
          }),
        ),
      );
      return shifts.length;
    },
  };
}
export type Actions = ReturnType<typeof createActions>;
