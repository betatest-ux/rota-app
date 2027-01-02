import { readCalendarFile } from '../import/ics';
import { readDelimited } from '../import/text';
import { toMinute } from '../time/london';
import { calendarFile, csvFile } from './outputs';

test('a spreadsheet file keeps commas, quotes and lines, and never runs a name as a sum', () => {
  const rows = [
    ['Name', 'Hours'],
    ['Late, kitchen', 7.5],
    ['The "big" one\nagain', -1],
    ['=HYPERLINK("x")', '-'],
  ];
  const file = csvFile(rows);
  expect(file.startsWith('\ufeffName,Hours\r\n')).toBe(true);
  expect(file).toContain(`"'=HYPERLINK(""x"")",'-`);
  expect(file).toContain('"The ""big"" one\nagain",-1');
  expect(readDelimited(file.slice(1), ',')[1]).toEqual(['Late, kitchen', '7.5']);
});

test('a calendar file reads back as the same shifts, on both sides of a clock change', () => {
  const event = (id: string, title: string, from: [string, string], to: [string, string]) => ({
    ...{ id, title, start: toMinute(...from), end: toMinute(...to) },
  });
  const events = [
    event('a', 'Early', ['2027-01-04', '07:00'], ['2027-01-04', '14:30']),
    event('b', 'Waking night', ['2027-03-27', '21:00'], ['2027-03-28', '07:00']),
    event('c', `Late; ${'é'.repeat(60)}, x`, ['2027-07-01', '14:00'], ['2027-07-01', '22:00']),
  ];
  const file = calendarFile(events, { now: toMinute('2027-01-01', '09:00'), name: 'My rota' });
  const encoder = new TextEncoder();
  file.split('\r\n').forEach((line) => expect(encoder.encode(line).length).toBeLessThan(76));
  expect(file).toContain('DTSTAMP:20270101T090000Z');
  const days = readCalendarFile(file, { today: '2027-01-01' })!.rota.people[0]!.days;
  expect(days.map(({ date, cell }) => [date, cell.kind === 'times' && cell.ranges[0]])).toEqual([
    ['2027-01-04', { start: '07:00', end: '14:30' }],
    ['2027-03-27', { start: '21:00', end: '07:00' }],
    ['2027-07-01', { start: '14:00', end: '22:00' }],
  ]);
  expect(days[2]!.text).toBe(events[2]!.title);
});
