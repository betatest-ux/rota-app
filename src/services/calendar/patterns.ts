import type { NewRow, Row, Store } from '@/db/store';
import { patternShiftId } from '@/db/store';
import { dateOf, dayNumber } from '@/domain/calendar/grid';
import type { Cycle } from '@/domain/patterns/pattern';
import { type PatternChange, regeneratePattern } from '@/domain/patterns/regenerate';
import { findClashesQuickly, resolveDuty } from '@/domain/shifts/duty';
import { wallClock } from '@/domain/time/london';
import type { NewId, UndoLabel } from '@/services/calendar/actions';

type Shift = Row<'shift'>;
type Version = Row<'pattern_version'>;

/** How many days ahead a pattern is filled in. It is topped up as time passes, without end. */
export const AHEAD = 730;
/** Topping up once a month is enough. Doing it every day would be a change to back up every day. */
const TOP_UP = 31;
/** No shift lasts long enough to reach another that starts this many days away. */
const REACH = 3;

export type PatternDraft = {
  /** Null for a new pattern. */
  patternId: string | null;
  jobId: string;
  name: string;
  /** Shift type ids. Null is a day off. An empty list ends the pattern. */
  cycle: Cycle;
  /** A date that is day 1 of the cycle. */
  anchor: string;
  from: string;
};
export type PatternPreview = PatternChange & { draft: PatternDraft };
export type PatternInUse = {
  pattern: Row<'pattern'>;
  /** What applies today. Null before it starts and once it has ended. */
  current: Version | null;
  /** What it changes to later, if that has been decided. An empty cycle means it stops then. */
  next: Version | null;
};
export type ShownShift = Pick<Shift, 'date' | 'shiftTypeId' | 'jobId' | 'status'> & {
  isNew: boolean;
};

export function createPatterns(options: {
  store: Store;
  newId: NewId;
  now: () => number;
  /** Takes a copy of the rota first. A pattern can change hundreds of shifts. */
  keepCopy: () => void;
}) {
  const { store, newId, now } = options;
  const today = () => wallClock(Math.floor(now() / 60_000)).date;
  const change = (label: UndoLabel, work: () => void) => store.change(label, work);
  const typesById = () => new Map(store.shiftTypes().map((type) => [type.id, type]));
  const later = (a: string, b: string) => (a > b ? a : b);

  /** As far as a pattern is filled in, which is never past the end of the job. */
  const horizon = (jobId: string) => {
    const ahead = dateOf(dayNumber(today()) + AHEAD);
    const end = store.get('job', jobId)?.endDate;
    return end && end < ahead ? end : ahead;
  };
  /** Moved shifts can be a long way from the day they fill, so this reads everything to come. */
  const upcoming = (from: string) =>
    store.shiftsBetween(dateOf(dayNumber(from) - REACH), '9999-12-31');
  const ownShifts = (patternId: string, shifts: Shift[]) => {
    const versions = new Set(store.patternVersions(patternId).map(({ id }) => id));
    return shifts.filter(({ patternVersionId: id }) => id !== null && versions.has(id));
  };
  const hasStarted = (shift: Shift) =>
    shift.date < today() || (shift.date === today() && resolveDuty(shift).start * 60_000 <= now());
  const isLocked = (shift: Shift) => shift.userEdited || hasStarted(shift);

  /** Days where one of the job's other shifts is in the way. */
  function takenBy(jobId: string, shifts: Shift[], own: Shift[]) {
    const types = typesById();
    const mine = new Set(own);
    const near = new Map<number, Shift[]>();
    for (const shift of shifts) {
      if (shift.jobId !== jobId || mine.has(shift)) continue;
      if (shift.status === 'cancelled' || shift.status === 'swapped') continue;
      const day = dayNumber(shift.date);
      for (let by = -REACH; by <= REACH; by++) {
        near.set(day + by, [...(near.get(day + by) ?? []), shift]);
      }
    }
    return (date: string, template: string) => {
      const others = near.get(dayNumber(date));
      const type = types.get(template);
      if (!others || !type) return false;
      const candidate = { id: '', jobId, date, segments: type.segments };
      return findClashesQuickly([candidate, ...others]).some(
        ({ first, second }) => first === '' || second === '',
      );
    };
  }

  function preview(draft: PatternDraft): PatternPreview {
    const { patternId, jobId, cycle, anchor } = draft;
    const types = typesById();
    const isNew = patternId === null;
    // A new pattern may begin in the past, where it only adds. A change never reaches back.
    const from = isNew ? draft.from : later(draft.from, today());
    const shifts = upcoming(from);
    const own = isNew ? [] : ownShifts(patternId, shifts);
    const changes = regeneratePattern({
      // A day whose type has been deleted becomes a day off.
      pattern: {
        id: patternId ?? '',
        cycle: cycle.map((id) => (id !== null && types.has(id) ? id : null)),
        anchor,
      },
      existing: own.map((shift) => ({
        id: shift.id,
        patternId: patternId!,
        date: shift.patternDate ?? shift.date,
        template: shift.shiftTypeId ?? '',
        locked: isLocked(shift),
      })),
      changeFrom: from,
      today: from,
      until: horizon(jobId),
      isTaken: takenBy(jobId, shifts, own),
    });
    return { ...changes, draft: { ...draft, from } };
  }

  function addShifts(version: Pick<Version, 'id' | 'patternId'>, jobId: string, add: Added) {
    const types = typesById();
    // Undo can leave an edited shift behind with the same id. It belongs to the user.
    const existing = store.patternShiftIds(version.patternId);
    for (const { date, template } of add) {
      const type = types.get(template);
      const id = patternShiftId(version.patternId, date);
      if (!type || existing.has(id)) continue;
      store.save('shift', {
        ...{ id, jobId, date, shiftTypeId: type.id, segments: type.segments },
        ...{ status: type.status, origin: 'pattern', userEdited: false },
        ...{ patternVersionId: version.id, patternDate: date },
      });
    }
  }
  type Added = PatternChange['add'];

  /** Saves the change as one step, and returns the pattern's id. */
  function apply(draft: PatternDraft): string {
    const planned = preview(draft);
    const { from, cycle, anchor, jobId } = planned.draft;
    const patternId = draft.patternId ?? newId();
    const versions = draft.patternId === null ? [] : store.patternVersions(patternId);
    const inForce = versions.filter((version) => version.effectiveFrom <= from).at(-1);
    const onlyNamed =
      inForce === versions.at(-1) &&
      inForce?.anchor === anchor &&
      JSON.stringify(inForce.cycle) === JSON.stringify(cycle);
    if (!onlyNamed) options.keepCopy();

    change('pattern', () => {
      store.save('pattern', { id: patternId, jobId, name: draft.name.trim() });
      if (onlyNamed) return;
      const types = typesById();
      // The same id on every phone, so merging two copies cannot make two versions for one day.
      const version = { id: `${patternId}:${from}`, patternId, effectiveFrom: from, anchor, cycle };
      store.save('pattern_version', version);
      // Shifts from a version that now never happens belong to this one.
      const replaced = versions.filter((v) => v.effectiveFrom >= from && v.id !== version.id);
      const moving = new Set(replaced.map(({ id }) => id));
      for (const shift of moving.size > 0 ? upcoming(from) : []) {
        if (moving.has(shift.patternVersionId ?? '')) {
          store.save('shift', { ...shift, patternVersionId: version.id });
        }
      }
      replaced.forEach(({ id }) => store.remove('pattern_version', id));

      const shifts = new Map(upcoming(from).map((shift) => [shift.id, shift]));
      planned.remove.forEach(({ id }) => store.remove('shift', id));
      for (const { row, template } of planned.replace) {
        const type = types.get(template)!;
        store.save('shift', {
          ...shifts.get(row.id)!,
          ...{ shiftTypeId: type.id, segments: type.segments, status: type.status },
          patternVersionId: version.id,
        });
      }
      addShifts(version, jobId, planned.add);
    });
    return patternId;
  }

  const draftOf = (patternId: string, part: Partial<PatternDraft>): PatternDraft => {
    const { jobId, name } = store.get('pattern', patternId)!;
    return { patternId, jobId, name, cycle: [], anchor: today(), from: today(), ...part };
  };

  /** Shifts of this type that a pattern added, that are still to come and nobody has changed. */
  const followers = (typeId: string) =>
    store
      .shiftsBetween(today(), '9999-12-31')
      .filter((s) => s.patternVersionId !== null && s.shiftTypeId === typeId && !isLocked(s));

  return {
    preview,
    apply,

    /** What the days would look like, for showing before anything is saved. */
    show({ draft, ...changes }: PatternPreview, from: string, to: string): ShownShift[] {
      const gone = new Set(changes.remove.map(({ id }) => id));
      const swapped = new Map(changes.replace.map(({ row, template }) => [row.id, template]));
      const old = store
        .shiftsBetween(from, to)
        .filter(({ id }) => !gone.has(id))
        .map(({ id, date, shiftTypeId, jobId, status }) => {
          const template = swapped.get(id);
          return {
            ...{ date, jobId, status, shiftTypeId: template ?? shiftTypeId },
            isNew: template !== undefined,
          };
        });
      const added = changes.add
        .filter(({ date }) => date >= from && date <= to)
        .map(({ date, template }) => ({
          ...{ date, shiftTypeId: template, jobId: draft.jobId },
          ...{ status: 'planned' as const, isNew: true },
        }));
      return [...old, ...added].sort((a, b) => a.date.localeCompare(b.date));
    },

    list(): PatternInUse[] {
      return store.patterns().map((pattern) => {
        const versions = store.patternVersions(pattern.id);
        const current = versions.filter((version) => version.effectiveFrom <= today()).at(-1);
        const next = versions.find((version) => version.effectiveFrom > today()) ?? null;
        return { pattern, current: current?.cycle.length ? current : null, next };
      });
    },

    stop: (patternId: string, from: string) => void apply(draftOf(patternId, { from })),
    previewStop: (patternId: string, from: string) => preview(draftOf(patternId, { from })),

    /** Takes a pattern off the list, with its shifts still to come. Nothing worked is lost. */
    remove(patternId: string) {
      const coming = ownShifts(patternId, upcoming(today())).filter((shift) => !isLocked(shift));
      options.keepCopy();
      change('removePattern', () => {
        coming.forEach(({ id }) => store.remove('shift', id));
        store.remove('pattern', patternId);
      });
    },

    /**
     * Run when the app opens, and after undo. Fills each pattern further ahead as time passes, and
     * clears what was filled in for a pattern that undo has since taken away.
     */
    fill() {
      const lost = store.lostPatternShifts(today());
      const work: (() => void)[] = lost.map(
        ({ id }) =>
          () =>
            store.remove('shift', id),
      );

      for (const pattern of store.patterns()) {
        const versions = store.patternVersions(pattern.id);
        const latest = versions.at(-1);
        if (!latest || latest.cycle.length === 0) continue;
        const until = horizon(pattern.jobId);
        const last = later(
          store.patternFilledTo(pattern.id) ?? '',
          dateOf(dayNumber(latest.effectiveFrom) - 1),
        );
        if (dayNumber(until) - dayNumber(last) < TOP_UP) continue;
        const from = dateOf(dayNumber(last) + 1);
        const { add } = preview({
          ...{ patternId: null, jobId: pattern.jobId, name: '', from },
          ...{ cycle: latest.cycle, anchor: latest.anchor },
        });
        if (add.length > 0) work.push(() => addShifts(latest, pattern.jobId, add));
      }
      if (work.length > 0) store.quietly(() => work.forEach((each) => each()));
    },

    following: (typeId: string) => followers(typeId).length,
    /** Saves a shift type. Shifts to come from a pattern take its new times. */
    saveType(type: NewRow<'shift_type'>) {
      const segments = JSON.stringify(type.segments);
      change('shiftType', () => {
        store.save('shift_type', type);
        followers(type.id)
          .filter((shift) => JSON.stringify(shift.segments) !== segments)
          .forEach((shift) => store.save('shift', { ...shift, segments: type.segments }));
      });
    },
  };
}
export type Patterns = ReturnType<typeof createPatterns>;
