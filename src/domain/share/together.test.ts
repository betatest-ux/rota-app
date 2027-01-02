import * as fc from 'fast-check';

import { toMinute } from '../time/london';
import { addDays } from '../time/periods';
import { type Busy, readSnapshot, writeSnapshot } from './snapshot';
import { freeTogether } from './together';

const work = (date: string, from: string, to: string, days = to > from ? 0 : 1): Busy => ({
  ...{ start: toMinute(date, from), end: toMinute(addDays(date, days), to) },
});

describe('a snapshot', () => {
  const sam = {
    ...{ name: 'Zoë | “S”', from: '2027-03-22', to: '2027-04-04' },
    busy: [
      work('2027-03-22', '07:00', '11:00'),
      work('2027-03-22', '15:00', '20:00'),
      // Over the night the clocks change.
      work('2027-03-27', '21:00', '07:00'),
      work('2027-03-29', '14:00', '14:30', 1),
      work('2027-04-04', '07:00', '14:30'),
    ],
  };
  test('is read back just as it was', () => {
    expect(readSnapshot(writeSnapshot(sam))).toEqual(sam);
    expect(readSnapshot(writeSnapshot({ ...sam, busy: [] }))).toEqual({ ...sam, busy: [] });
  });
  test('a night that is still going when it starts is not left out', () => {
    const night = { start: toMinute('2027-01-03', '21:00'), end: toMinute('2027-01-04', '07:30') };
    const sent = readSnapshot(
      writeSnapshot({ name: 'Sam', from: '2027-01-04', to: '2027-01-10', busy: [night] }),
    );
    expect(sent?.busy).toEqual([{ ...night, start: toMinute('2027-01-04', '00:00') }]);
  });
  test('works for any rota', () => {
    const shift = fc.tuple(
      ...[fc.integer({ min: 0, max: 89 }), fc.integer({ min: 0, max: 1439 })],
      fc.integer({ min: 1, max: 1440 }),
    ) as fc.Arbitrary<[number, number, number]>;
    const clock = (minute: number) =>
      `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
    fc.assert(
      fc.property(fc.uniqueArray(shift, { selector: ([day]) => day }), (shifts) => {
        const busy = shifts
          .map(([day, start, length]) => {
            const date = addDays('2027-04-01', day);
            const end = (start + length) % 1440;
            return work(date, clock(start), clock(end));
          })
          .sort((a, b) => a.start - b.start);
        const own = { name: 'A', from: '2027-04-01', to: '2027-06-30', busy };
        expect(readSnapshot(writeSnapshot(own))).toEqual(own);
      }),
    );
  });
  test('three months of a usual pattern is small enough to scan', () => {
    const times = [
      ['07:00', '14:30'],
      ['14:00', '22:00'],
      ['21:00', '07:00'],
    ] as const;
    const busy = Array.from({ length: 91 }, (_, i) => i)
      .filter((i) => i % 7 < 5)
      .map((i) => work(addDays('2027-01-01', i), times[i % 3]![0], times[i % 3]![1]));
    const text = writeSnapshot({ name: 'Sam', from: '2027-01-01', to: '2027-04-01', busy });
    expect(text.length).toBeLessThan(200);
  });
  test('anything else, or anything changed, is not read', () => {
    const good = writeSnapshot(sam);
    for (const text of [
      ...['', 'hello', 'https://example.com', good.replace('MSWC1', 'MSWC2'), `${good}|more`],
      ...[good.replace('2027-03-22', '2027-02-30'), good.replace('2027-03-22', 'soon')],
      ...[good.replace('0700-1100', '2500-1100'), good.replace('~1', '~9'), `${good}z`],
      ...[`MSWC1|2027-01-01|%E0%A4%A|0700-1400|A`, `MSWC1|2027-01-01|A|0700-1400|!`],
      `MSWC1|2027-01-01|A|0700-1400|${'A'.repeat(401)}`,
    ])
      expect(readSnapshot(text)).toBeNull();
    expect(readSnapshot('MSWC1|2027-01-01|%0A%E2%80%AESam|0700-1400|A')?.name).toBe('Sam');
  });
});

describe('free time together', () => {
  const week = ['2027-01-04', '2027-01-10'] as const;
  const shown = (...people: Busy[][]) =>
    freeTogether(
      people.map((busy, i) => ({ id: String(i), busy })),
      ...week,
    ).map(
      (day) =>
        `${day.date.slice(8)} ${day.allDay ? 'all day' : `${day.from}-${day.to}`}${day.justFinished.join('')}`,
    );
  test('whole days, parts of days and days with nothing', () => {
    const me = [work('2027-01-04', '07:00', '14:30'), work('2027-01-06', '08:00', '20:00')];
    const them = [
      work('2027-01-04', '17:00', '22:00'),
      work('2027-01-05', '14:00', '22:00'),
      work('2027-01-06', '20:00', '22:00'),
    ];
    expect(shown(me, them)).toEqual([
      ...['04 14:30-17:00', '05 08:00-14:00'],
      ...['07 all day', '08 all day', '09 all day', '10 all day'],
    ]);
  });
  test('says who has just finished a night', () => {
    const nights = [work('2027-01-04', '21:00', '07:00'), work('2027-01-05', '21:00', '09:30')];
    expect(shown([], nights).slice(0, 3)).toEqual([
      ...['04 08:00-21:00', '05 08:00-21:001', '06 09:30-23:001'],
    ]);
  });
  test('two hours counts, and a minute less does not', () => {
    const until = (time: string) => [
      work('2027-01-04', '08:00', '21:00'),
      work('2027-01-05', '08:00', time),
    ];
    expect(shown(until('21:01')).slice(0, 2)).toEqual(['04 21:00-23:00', '06 all day']);
  });
});
