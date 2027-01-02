import type { SegmentKind } from '../shifts/duty';
import { readPartDate } from './dates';
import { type Cell, tidyCode } from './cells';
import { type Meanings, keyOf } from './meanings';
import type { FoundDay, FoundRota } from './table';

/** The rota out of a My Kit backup from socialcarekit.com. Nothing else in the file is read. */
export type KitRota = {
  rota: FoundRota;
  /** Shift types the pattern uses that no shift in the file does. They have no real date. */
  unused: FoundDay[];
  /** Its shift types, for any you do not have yet. */
  meanings: Meanings;
  /** The pattern it was filling in by itself. Each day is a key in `meanings`, or null for off. */
  pattern: { name: string; anchor: string; cycle: (string | null)[] } | null;
};

const MOST = 5000;
const colours: Record<string, string> = {
  ...{ teal: '#0f5257', amber: '#f4a259', blue: '#1f3a6e' },
  ...{ purple: '#5b4b9a', green: '#2e7d4f', red: '#c8553d' },
};
const kinds: Record<string, SegmentKind> = { sleep: 'sleep_in', night: 'waking_night' };

type Loose = Record<string, unknown>;
const object = (value: unknown): Loose =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Loose) : {};
const list = (value: unknown): Loose[] =>
  Array.isArray(value) ? value.slice(0, MOST).map(object) : [];
const words = (value: unknown, most: number) =>
  typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, most) : '';
const time = (value: unknown) =>
  typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : null;
const date = (value: unknown) =>
  typeof value === 'string' && /^20\d\d-\d\d-\d\d$/.test(value) && isDate(value) ? value : null;
const isDate = (value: string) => {
  const part = readPartDate(value)?.part;
  const real = new Date(`${value}T00:00:00Z`);
  return (
    part !== undefined && !Number.isNaN(real.getTime()) && real.toISOString().startsWith(value)
  );
};

export function readMyKit(text: string): KitRota | null {
  let data: Loose;
  try {
    const file = object(JSON.parse(text));
    if (file.kind !== 'sck-my-kit') return null;
    data = object(JSON.parse(String(object(file.data).sck_rota_v1)));
  } catch {
    return null;
  }
  const meanings: Meanings = {};
  const cells = new Map<string, Cell>();
  /** A shift copies its type's name, times and so on, so both are read the same way. */
  const read = (item: Loose, typeId: string) => {
    const [start, end] = [time(item.start), time(item.end)];
    const name = words(item.name, 40);
    if (!start || !end || start === end || name === '') return null;
    const cell = {
      ...{ kind: 'times' as const, ranges: [{ start, end }] },
      ...{ code: tidyCode(name) || null, check: false },
    };
    const key = keyOf(cell)!;
    cells.set(key, cell);
    const length = (Number(end.slice(0, 2)) - Number(start.slice(0, 2)) + 24) % 24 || 24;
    const brk = typeof item.brk === 'number' && Number.isInteger(item.brk) ? item.brk : 0;
    const unpaid = brk > 0 && brk < length * 60 - 60 ? { unpaidBreakMinutes: brk } : {};
    meanings[key] ??= {
      kind: 'new',
      type: {
        ...{ name, shortCode: words(item.code, 3) || name.slice(0, 2).toUpperCase() },
        colour: colours[String(item.colour)] ?? colours.teal!,
        segments: [{ kind: kinds[typeId] ?? 'work', start, end, ...unpaid }],
      },
    };
    return { key, cell, name };
  };
  const types = new Map(
    list(data.types).flatMap((type) => {
      const found = read(type, String(type.id));
      return found ? [[String(type.id), found.key] as const] : [];
    }),
  );
  const days = list(data.shifts).flatMap((shift): FoundDay[] => {
    const [on, found] = [date(shift.date), read(shift, String(shift.type))];
    const note = words(shift.note, 120);
    return on && found
      ? [{ date: on, text: found.name, cell: found.cell, ...(note === '' ? {} : { note }) }]
      : [];
  });
  if (days.length === 0) return null;
  days.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const auto = list(data.patterns).find(({ id }) => id === data.auto && data.auto !== '');
  const anchor = date(auto?.start);
  const cycle = Array.isArray(auto?.days)
    ? auto.days.slice(0, 400).map((id) => types.get(String(id)) ?? null)
    : [];
  const onRota = new Set(days.map((day) => keyOf(day.cell)));
  const used = new Set([...onRota, ...cycle]);
  return {
    rota: {
      people: [{ name: '', days }],
      first: days[0]!.date,
      last: days.at(-1)!.date,
      sure: true,
    },
    unused: [...cells].flatMap(([key, cell]) =>
      cycle.includes(key) && !onRota.has(key) ? [{ date: '', text: '', cell }] : [],
    ),
    meanings: Object.fromEntries(Object.entries(meanings).filter(([key]) => used.has(key))),
    pattern:
      anchor && cycle.some((key) => key !== null)
        ? { name: words(auto?.name, 40), anchor, cycle }
        : null,
  };
}
