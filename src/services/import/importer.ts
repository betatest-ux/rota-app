import type { NewRow, Store } from '@/db/store';
import { type Comparison, type RotaChange, compareRota } from '@/domain/import/changes';
import {
  type KnownType,
  type Meaning,
  type Meanings,
  type Question,
  type Wanted,
  questionsFor,
} from '@/domain/import/meanings';
import type { KitRota } from '@/domain/import/my-kit';
import { type FoundPerson, type FoundRota, isSameName } from '@/domain/import/table';
import { dateOf, dayNumber } from '@/domain/calendar/grid';
import type { NewId } from '@/services/calendar/actions';
import type { PatternDraft } from '@/services/calendar/patterns';
import { keepBookingRight } from '@/services/leave/leave';

/** What was chosen last time, so that the next rota takes a few taps. */
type Remembered = {
  name?: string;
  codes?: Meanings;
  /** When each import was saved. A shift changed since then was changed by the user. */
  saved?: number[];
};
/** Enough for a new rota every week for two years. */
const MOST_SAVED = 104;
const settingId = (jobId: string) => `import:${jobId}`;

/** Brings the rota of one job in from somewhere else. Nothing is saved before `apply`. */
export function createImporter(options: { store: Store; newId: NewId; keepCopy: () => void }) {
  const { store, newId, keepCopy } = options;
  const remembered = (jobId: string) => store.setting<Remembered>(settingId(jobId), {});
  const typesFor = (jobId: string): KnownType[] =>
    store.shiftTypes().filter((type) => type.jobId === null || type.jobId === jobId);
  const nameOf = ({ name, segments }: Extract<Wanted['newType'], object>) =>
    JSON.stringify([name, segments]);

  return {
    typesFor,
    /** The user's own row, if it is known. */
    whoIs(rota: FoundRota, jobId: string): FoundPerson | null {
      if (rota.people.length === 1) return rota.people[0]!;
      const { name } = remembered(jobId);
      if (!name) return null;
      const same = rota.people.filter((person) => isSameName(person.name, name));
      return same.length === 1 ? same[0]! : null;
    },

    questions(person: FoundPerson, jobId: string, kit: KitRota | null): Question[] {
      const days = [...person.days, ...(kit?.unused ?? [])];
      const known = questionsFor(days, typesFor(jobId), remembered(jobId).codes);
      if (!kit) return known;
      // SocialCareKit knows what its own shifts are.
      return known.map((question) => ({
        ...question,
        dates: question.dates.filter((date) => date !== ''),
        meaning:
          question.meaning === null || question.meaning.kind === 'times'
            ? (kit.meanings[question.key] ?? question.meaning)
            : question.meaning,
      }));
    },

    compare(person: FoundPerson, jobId: string, meanings: Meanings): Comparison {
      const dates = person.days.map(({ date }) => date).sort();
      const { saved = [] } = remembered(jobId);
      const existing = store
        .shiftsBetween(dates[0] ?? '', dates.at(-1) ?? '')
        .filter((shift) => shift.jobId === jobId)
        .map((shift) => ({
          ...shift,
          edited: shift.userEdited && !saved.includes(shift.updatedAt),
        }));
      return compareRota(person.days, { meanings, types: typesFor(jobId), existing });
    },

    /** Saves the chosen changes as one step, so that one undo puts it all back. */
    apply(chosen: {
      jobId: string;
      changes: RotaChange[];
      meanings: Meanings;
      name: string;
      /** The days of a pattern to carry on with, whose shift types are needed too. */
      cycle?: (string | null)[];
    }): void {
      const { jobId, changes, name, cycle = [] } = chosen;
      if (changes.length > 0) keepCopy();
      const codes: Meanings = { ...remembered(jobId).codes, ...chosen.meanings };
      store.change('import', () => {
        const made = new Map<string, string>();
        let position = Math.max(0, ...store.shiftTypes().map((type) => type.position + 1));
        const typeId = ({ typeId: id, newType }: Pick<Wanted, 'typeId' | 'newType'>) => {
          if (!newType) return id;
          const key = nameOf(newType);
          const before = made.get(key);
          if (before) return before;
          const row: NewRow<'shift_type'> = {
            ...{ id: newId(), jobId, ...newType, icon: null },
            ...{ position: position++, hidden: false, status: 'planned' },
          };
          store.save('shift_type', row);
          made.set(key, row.id);
          return row.id;
        };
        let savedAt: number | undefined;
        const save = (row: NewRow<'shift'>) => {
          store.save('shift', row);
          savedAt ??= store.get('shift', row.id)?.updatedAt;
        };
        for (const change of changes) {
          const before =
            change.kind === 'add' && change.shiftId === null
              ? undefined
              : store.get('shift', change.shiftId!);
          if (change.kind === 'remove') {
            if (!before) continue;
            // A pattern would put a deleted shift back, so one of its own is cancelled instead.
            if (before.patternVersionId === null) {
              keepBookingRight(store, before, null);
              store.remove('shift', before.id);
            } else save({ ...before, status: 'cancelled', userEdited: true });
            continue;
          }
          const { wanted, date } = change;
          const row: NewRow<'shift'> = {
            ...(before ?? { id: newId(), jobId, origin: 'import' }),
            ...{ date, status: wanted.status, segments: wanted.segments, userEdited: true },
            ...{ shiftTypeId: typeId(wanted), note: before?.note ?? wanted.note },
          };
          save({ ...row, leaveBookingId: keepBookingRight(store, before, row) });
        }
        for (const key of cycle) {
          const meaning = key === null ? undefined : codes[key];
          if (meaning?.kind === 'new') typeId({ typeId: null, newType: meaning.type });
        }
        for (const [key, meaning] of Object.entries(codes)) {
          if (meaning.kind !== 'new') continue;
          const id = made.get(nameOf(meaning.type));
          if (id) codes[key] = { kind: 'type', id };
          else delete codes[key];
        }
        const { name: known, saved = [] } = remembered(jobId);
        store.saveSetting(settingId(jobId), {
          ...{ name: name || known, codes },
          saved: [...saved, ...(savedAt === undefined ? [] : [savedAt])].slice(-MOST_SAVED),
        } satisfies Remembered);
      });
    },

    /** The pattern SocialCareKit was filling in, to carry on with from the day after the rota ends. */
    patternFrom(kit: KitRota, jobId: string): PatternDraft | null {
      if (!kit.pattern) return null;
      const { codes = {} } = remembered(jobId);
      const cycle: (string | null)[] = [];
      for (const key of kit.pattern.cycle) {
        const meaning: Meaning | undefined = key === null ? { kind: 'off' } : codes[key];
        if (meaning?.kind === 'type') cycle.push(meaning.id);
        else if (meaning?.kind === 'off') cycle.push(null);
        // A working day must never turn into a day off.
        else return null;
      }
      if (cycle.every((id) => id === null)) return null;
      return {
        ...{ patternId: null, jobId, name: kit.pattern.name, cycle, anchor: kit.pattern.anchor },
        from: dateOf(dayNumber(kit.rota.last) + 1),
      };
    },
  };
}
export type Importer = ReturnType<typeof createImporter>;
