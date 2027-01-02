import type { ShiftStatus } from '@/db/schema';
import type { StarterId } from '@/domain/calendar/starter';
import type { SegmentInput, SegmentKind } from '@/domain/shifts/duty';
import type { Nation } from '@/rules';

import * as dates from './dates';

export const kinds: Record<SegmentKind, string> = {
  work: 'Working',
  waking_night: 'Waking night',
  sleep_in: 'Sleep-in',
  on_call_home: 'On call at home',
  on_call_site: 'On call at work',
  training: 'Training',
  supervision: 'Supervision',
  travel_between_sites: 'Travel between visits',
};
export const statuses: Record<ShiftStatus, string> = {
  planned: 'Planned',
  worked: 'Worked',
  swapped: 'Swapped with someone',
  cancelled: 'Cancelled',
  sick: 'Off sick',
  leave: 'On leave',
};
export const nations: Record<Nation, string> = {
  england: 'England',
  wales: 'Wales',
  scotland: 'Scotland',
  northern_ireland: 'Northern Ireland',
};
/** The short code is always shown, so a colour never has to be recognised on its own. */
export const starterNames: Record<StarterId, { name: string; code: string }> = {
  early: { name: 'Early', code: 'E' },
  late: { name: 'Late', code: 'L' },
  long_day: { name: 'Long day', code: 'LD' },
  waking_night: { name: 'Waking night', code: 'N' },
  sleep_in: { name: 'Sleep-in', code: 'SI' },
  late_sleep_early: { name: 'Late, sleep-in and early', code: 'LSE' },
  on_call: { name: 'On call', code: 'OC' },
  training: { name: 'Training', code: 'TR' },
  supervision: { name: 'Supervision', code: 'SV' },
  annual_leave: { name: 'Annual leave', code: 'AL' },
  sick: { name: 'Sick', code: 'S' },
};

const plural = (number: number, one: string) => `${number} ${one}${number === 1 ? '' : 's'}`;

export const calendar = {
  tab: 'Calendar',
  view: 'View',
  views: { month: 'Month', week: 'Week', list: 'List' },
  today: 'Today',
  tomorrow: 'Tomorrow',
  previous: { month: 'Previous month', week: 'Previous week' },
  next: { month: 'Next month', week: 'Next week' },
  undo: (what: string) => `Undo: ${what}`,
  redo: (what: string) => `Redo: ${what}`,
  nothingToUndo: 'Nothing to undo',
  search: 'Search',
  addShifts: 'Add shifts',
  select: 'Select days',
  copyWeek: 'Copy week',
  done: 'Done',
  cancel: 'Cancel',

  nextShift: 'Next shift',
  onShift: 'On shift now',
  /** Further off than a day, people count the dates: Friday night to Monday morning is 3 days. */
  startsIn: (minutes: number, days: number) =>
    `Starts in ${minutes >= 1440 && days >= 2 ? `${days} days` : dates.length(minutes)}`,
  endsIn: (minutes: number) => `Ends in ${dates.countdown(minutes)}`,

  nothing: 'Nothing on this day.',
  noShifts: 'no shifts',
  addShift: 'Add a shift',
  addAppointment: 'Add an appointment',
  bankHoliday: (title: string) => `Bank holiday: ${title}`,
  clash: 'Overlaps another shift',
  clashes: (names: string[]) => `This overlaps ${names.join(' and ')}.`,
  more: (number: number) => `+${number}`,
  hasNote: 'has a note',
  parts: (segments: SegmentInput[]) =>
    segments.map(({ kind, start, end }) => `${kinds[kind]} ${start} to ${end}`).join(', '),
  shift: 'Shift',
  allDay: 'All day',

  listEmpty: 'No shifts yet. Go to Month and tap Add shifts.',
  earlier: 'Show earlier days',
  weekEmpty: 'Nothing on',

  paintJob: 'Which job?',
  paintHelp: (name: string) => `Tap each day you work ${name}. Tap again to take it off.`,
  paintLeaveHelp: (name: string) => `Tap each day for ${name}. Tap again to take it off.`,
  rubberHelp: 'Tap a day to clear its shifts.',
  rubber: 'Clear',
  shiftTypes: 'Shift types',
  willAdd: (name: string) => `Adds or takes off ${name}`,
  willClear: 'Clears the shifts',

  selected: (number: number) => (number === 0 ? 'Tap the days you want.' : plural(number, 'day')),
  selectWeek: 'Whole week',
  copy: 'Copy',
  change: 'Change type',
  mark: 'Mark as',
  clear: 'Clear',
  pasteHelp: 'Go to where you want them and tap the first day.',
  pasteWeekHelp: 'Go to the week you want and tap any day in it.',
  copied: (number: number) =>
    number === 0 ? 'There were no shifts to copy.' : `${plural(number, 'shift')} added.`,

  dayLabel: (date: string, parts: string[]) => [dates.day(date), ...parts].join(', '),
} as const;

export const edit = {
  save: 'Save',
  ok: 'OK',
  cancel: 'Cancel',
  close: 'Close',
  remove: 'Delete',
  notes: 'Private notes',
  confidential: "Don't include residents' names or details.",
  leaveTitle: 'Leave without saving?',
  leaveDetail: 'Your changes on this page will be lost.',
  leave: 'Leave',

  newShift: 'Add a shift',
  shift: 'Shift',
  gone: 'This is not in your rota any more.',
  type: 'Shift type',
  job: 'Job',
  date: 'Date',
  status: 'Mark this shift as',
  parts: 'Times',
  part: (number: number) => `Part ${number}`,
  partKind: 'Type of work',
  start: 'Start',
  end: 'End',
  addPart: 'Add another part',
  removePart: (number: number) => `Remove part ${number}`,
  partsHelp:
    'Use parts for a split shift, or a duty such as a late, a sleep-in and an early in one go.',
  unpaidBreak: 'Unpaid break, in minutes',
  paidBreak: 'Paid break, in minutes',
  activeSleepIn: 'Minutes awake and working',
  activeOnCall: 'Minutes called out',
  unpaid: 'My employer pays for this',
  moreTimes: 'Breaks and pay',
  lasts: (minutes: number) => `Lasts ${dates.length(minutes)}.`,
  badTimes: 'These times or breaks do not fit together. Check them before you save.',
  repeated: (time: string) =>
    `The clocks go back that night, so ${time} happens twice. Which one is it?`,
  earlierHour: 'The first',
  laterHour: 'The second',
  skipped: (time: string) =>
    `The clocks go forward that night, so ${time} does not happen. An hour later is used.`,

  pictures: 'Pictures',
  picturesHelp: 'Kept on this phone and in your backups. Left out of anything you share.',
  takePicture: 'Take a picture',
  choosePicture: 'Choose a picture',
  picture: (number: number) => `Picture ${number}`,
  removePicture: 'Remove picture',
  noCamera: 'The app is not allowed to use the camera. You can change this in your phone settings.',
  pictureFailed: 'That picture could not be added.',

  name: 'Name',
  code: 'Short code',
  codeHelp: 'Up to 4 letters. Shown on the calendar.',
  colour: 'Colour',
  icon: 'Icon',
  noIcon: 'No icon',
  findIcon: 'Find an icon',
  ownColour: 'Any colour',
  hue: 'From red to purple',
  strength: 'Strength',
  brightness: 'Brightness',
  preview: 'How it looks',
  needsName: 'Give it a name first.',
  needsCode: 'Give it a short code first.',

  shiftTypes: 'Shift types',
  shiftTypesHelp: 'Changing a type does not alter shifts you added yourself.',
  newShiftType: 'Add a shift type',
  shiftType: 'Shift type',
  startsAs: 'Counts as',
  startsAsOptions: { planned: 'Work', leave: 'Leave', sick: 'Sickness' },
  forJob: 'Used for',
  anyJob: 'Any job',
  hidden: 'Hide when adding shifts',
  isHidden: 'Hidden',
  removeTypeTitle: 'Delete this shift type?',
  removeTypeDetail: 'Shifts already on your calendar stay, but lose its name and colour.',
  moveUp: (name: string) => `Move ${name} up`,
  moveDown: (name: string) => `Move ${name} down`,

  jobs: 'Jobs',
  newJob: 'Add a job',
  jobName: 'Job or workplace',
  jobNameExample: 'For example, Oak House',
  employer: 'Employer',
  workplace: 'Address or unit',
  nation: 'Where you work',
  nationHelp: 'Used for bank holidays and minimum wage.',
  hours: 'Your hours',
  hoursOptions: { fixed: 'Regular', irregular: 'Zero hours or they vary' },
  contracted: 'Contracted hours a week',
  contractedHelp: 'Leave empty if you have none.',
  badHours: 'Contracted hours need to be a number between 0 and 168.',
  jobStart: 'Started on',
  jobEnd: 'Finished on',
  addDate: 'Add a date',
  removeDate: 'Remove the date',
  badJobDates: 'The finish date is before the start date.',
  removeJobTitle: 'Delete this job?',
  removeJobDetail: 'Its shifts, patterns, pay and leave go too. You can undo this.',
  lastJob: 'You need at least one job, so this one cannot be deleted.',

  newAppointment: 'Add an appointment',
  appointment: 'Appointment',
  appointmentHelp: 'Appointments never count towards your hours or pay.',
  title: 'What is it?',
  allDay: 'All day',
  firstDay: 'First day',
  lastDay: 'Last day',
  badAppointment: 'It ends before it starts.',
} as const;

export const setup = {
  start: 'Get started',
  haveBackup: 'I have a backup',
  free: 'Free, with no account. Your rota stays on your phone.',
  jobTitle: 'Where do you work?',
  next: 'Next',
  back: 'Back',
  shiftsTitle: 'Which shifts do you work?',
  shiftsHelp: 'Change the times to match yours. You can add more shift types later.',
  changeTimes: (name: string) => `Change the times for ${name}`,
  patternTitle: 'Do your shifts follow a pattern?',
  patternHelp:
    'For example 4 on, 4 off, or a rota that repeats every few weeks. Set it up once and the app fills in your shifts.',
  patternYes: 'Yes, set up my pattern',
  patternNo: 'No, I will add shifts myself',
  patternLater: 'You can add or change patterns at any time, in More.',
  partsLater: 'Has three parts. You can change their times later, in More.',
} as const;

export const search = {
  title: 'Search',
  label: 'Search your shifts',
  help: 'Looks in notes, shift types, jobs and workplaces.',
  none: 'Nothing found.',
  many: (limit: number) => `Showing the newest ${limit}. Type more to narrow it down.`,
} as const;

export const more = {
  tab: 'More',
  rota: 'Your rota',
  settings: 'Settings',
  appearance: 'Light or dark',
  appearances: { system: 'Same as phone', light: 'Light', dark: 'Dark' },
  weekStart: 'Weeks start on',
  widgets: 'Home screen widgets',
  widgetsHelp: {
    button: 'See your shifts without opening the app.',
    byHand:
      'See your shifts without opening the app. Hold your finger on an empty part of your home screen, tap Edit or Widgets, and search for My Shift.',
  },
  addWidget: { next: 'Add the Next shift widget', week: 'Add the This week widget' },
  kit: 'SocialCareKit',
  kitHelp: 'These open in your browser.',
  courses: 'Free courses',
  trainingRecord: 'Training record',
  wellbeing: 'Wellbeing',
  offers: 'Offers for care staff',
  contact: 'Contact us',
  reportError: 'Report a mistake',
  about: 'About this app',
  aboutText:
    'My Shift Work Calendar is a free rota planner for people who work shifts in UK residential care. Every feature is free, with no account and no limits.',
  aboutKit:
    'SocialCareKit gives UK social care staff free tools, templates, guides and courses, with no sign-up.',
  privacyTitle: 'Your privacy',
  privacy:
    'Your rota stays on this phone unless you choose to back it up or share it. The app does not track you. If you choose to watch the optional video ad, Google handles that ad.',
  sourcesTitle: 'Where the facts come from',
  sources:
    'Bank holidays and pay rates come from GOV.UK. They were last checked on the date shown.',
  checkedOn: (date: string) => `Last checked ${date}`,
  adviceTitle: 'Guidance, not legal advice',
  advice:
    'The app points out things that are worth checking. Your contract and employer may say something different.',
  licences: 'Made with',
  licencesText:
    'Inter and Plus Jakarta Sans are used under the SIL Open Font Licence. Icons are from Pictogrammers, under the Apache 2.0 licence. On Android, Tesseract and ZXing read pictures, also under the Apache 2.0 licence. Codes are made with qrcode-generator by Kazuhiko Arase, under the MIT licence.',
  version: (version: string) => `Version ${version}`,
} as const;
