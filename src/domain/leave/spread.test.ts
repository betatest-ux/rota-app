import { sickSpells, spreadLeave } from './spread';

const week = { startDate: '2027-03-29', endDate: '2027-04-04', minutes: 1440 };
it('puts leave on the shifts it covers, by their length', () => {
  const shifts = [
    { date: '2027-03-30', minutes: 720 },
    { date: '2027-04-01', minutes: 360 },
  ];
  expect(spreadLeave(week, shifts)).toEqual([
    { date: '2027-03-30', minutes: 960 },
    { date: '2027-04-01', minutes: 480 },
  ]);
});
it('spreads leave evenly with no shifts, or only ones with no paid hours', () => {
  const sleepIn = [{ date: '2027-03-30', minutes: 0 }];
  for (const shifts of [[], sleepIn]) {
    const days = spreadLeave(week, shifts);
    expect(days).toHaveLength(7);
    expect(days.reduce((total, { minutes }) => total + minutes, 0)).toBe(1440);
  }
});

const day = (start: string, end = start) => ({ start, end, minutes: 60, shifts: 1 });
it('joins sickness into one spell until there is work in between', () => {
  const sick = [
    day('2027-01-20'),
    day('2027-01-04', '2027-01-08'),
    day('2027-01-06'),
    day('2027-01-12'),
  ];
  expect(sickSpells(sick, ['2027-01-15', '2027-01-25'])).toEqual([
    { start: '2027-01-04', end: '2027-01-12', minutes: 180, shifts: 3 },
    day('2027-01-20'),
  ]);
});
it('does not count work on the day sickness began or ended as in between', () => {
  const spells = sickSpells([day('2027-01-04'), day('2027-01-05')], ['2027-01-04', '2027-01-05']);
  expect(spells).toHaveLength(1);
});
