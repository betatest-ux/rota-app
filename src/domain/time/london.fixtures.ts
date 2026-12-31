/** Shared by the unit tests and the on-phone check, so both run exactly the same cases. */
export const timeCases = [
  { name: 'ordinary night', date: '2027-01-12', start: '21:00', end: '07:00', minutes: 600 },
  { name: 'clocks go forward', date: '2027-03-27', start: '21:00', end: '07:00', minutes: 540 },
  { name: 'clocks go back', date: '2027-10-30', start: '21:00', end: '07:00', minutes: 660 },
  { name: 'late shift', date: '2027-06-01', start: '14:00', end: '22:30', minutes: 510 },
  { name: 'full 24 hours', date: '2027-06-01', start: '08:00', end: '08:00', minutes: 1440 },
  { name: 'New Year night', date: '2027-12-31', start: '20:00', end: '08:00', minutes: 720 },
] as const;
