/** What the last change was, for "Undo: ...". The names on the left are saved with each change. */
export const undoLabels = {
  setUp: 'set up',
  paint: 'change on a day',
  add: 'add shift',
  edit: 'edit shift',
  remove: 'remove shift',
  status: 'mark shift',
  copy: 'copy shifts',
  order: 'change order',
  job: 'edit job',
  removeJob: 'remove job',
  shiftType: 'edit shift type',
  removeShiftType: 'remove shift type',
  appointment: 'edit appointment',
  removeAppointment: 'remove appointment',
  settings: 'change setting',
} as const;
