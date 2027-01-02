import type { ImportProblem } from '@/services/import/open-rota';

import { shortDay, week } from './dates';

const some = (number: number, one: string, many = `${one}s`) =>
  `${number.toLocaleString('en-GB')} ${number === 1 ? one : many}`;
const list = (items: string[], most = 4) =>
  items.length <= most
    ? items.join(', ')
    : `${items.slice(0, most).join(', ')} and ${items.length - most} more`;

const problems: Record<ImportProblem, string> = {
  nothing:
    'The app could not find a rota there. It looks for dates or days with shifts next to them. A flat, well-lit picture of the whole table works best.',
  oldExcel:
    'That is an older kind of Excel file. Open it in Excel or Google Sheets, save it as .xlsx, then try again.',
  otherFile: 'The app cannot read that kind of file.',
  backup: 'That is a backup of this app. You can open it from Backup.',
  cannotOpen: 'That file could not be opened. It may be damaged or need a password.',
};

/** Bringing a rota in from somewhere else. */
export const importing = {
  title: 'Bring in a rota',
  help: 'Use a picture, PDF, Excel file, CSV, calendar file or a message. You check everything before it is saved.',
  private:
    'It is read on this phone and is not sent anywhere. Only your own shifts are kept. The app’s copy of the picture is deleted when you finish.',
  careful:
    'Check that your employer is happy for you to take pictures of the rota. Keep residents’ names out of it.',
  job: 'Which job is it for?',
  from: 'Where is the rota?',
  take: 'Take a picture',
  choose: 'Choose a picture',
  file: 'Choose a file',
  paste: 'Paste a message or table',
  pasteHelp: 'For example: “Mon 4 Jan 7.30-15.00, Tues off, Weds LD”',
  readPasted: 'Read it',
  kitTitle: 'Coming from the SocialCareKit Shift Rota?',
  kitHelp:
    'On the website or in the SocialCareKit app, open My Kit and save a backup file. Then choose that file here. Only your rota is read from it.',
  kitLink: 'Open the Shift Rota',
  noCamera: 'The app is not allowed to use the camera. You can turn that on in phone settings.',
  reading: (page: number, pages: number) =>
    pages > 1 ? `Reading page ${page} of ${pages}…` : 'Reading the rota…',
  problems,
  again: 'Try another',

  whoTitle: 'Which row is yours?',
  whoHelp: 'The app remembers this for next time.',
  noName: (number: number) => `Row ${number}, no name`,
  row: (texts: string[]) => list(texts, 5),

  datesTitle: 'Dates',
  dates: (first: string, last: string) => `This rota is for ${week(first, last)}.`,
  datesUnsure:
    'The rota does not say which week it is for, so check this date. The app worked out the rest.',
  firstDay: 'First day on the rota',
  codesTitle: 'What do these mean?',
  codesHelp: 'The app remembers your answers for next time.',
  knownTitle: 'These are already known',
  on: (dates: string[]) =>
    dates.length === 0 ? 'In your pattern' : `On ${list(dates.map(shortDay), 3)}`,
  yours: 'You added or changed this yourself',
  checkTimes: 'These times could be read in two ways, so check them.',
  meaning: {
    off: 'Day off',
    skip: 'Leave out',
    new: 'A new shift type',
    times: 'Use these times',
    work: 'Working',
    waking_night: 'Waking night',
    sleep_in: 'Sleep-in',
  },
  newName: 'Name of the shift type',
  answerFirst: (number: number) => `${some(number, 'more answer')} needed`,
  next: 'See what changes',

  changesTitle: 'What changed',
  check: 'Check each day against your rota. Untick anything that is not right.',
  picture: 'The rota you chose',
  nothingNew: 'Nothing to change. Your calendar already matches this rota.',
  same: (number: number) => `${some(number, 'shift')} already right.`,
  add: 'New',
  back: 'Back on',
  change: (from: string) => `Was ${from}`,
  remove: 'No longer on the rota',
  moved: (date: string) => `Moved to ${shortDay(date)}`,
  unsure: 'The rota says nothing for this day. Tick to remove it.',
  kept: (dates: string[]) =>
    `Left as they are, because you have already said what happened: ${list(dates.map(shortDay), 7)}.`,
  unread: (days: { date: string; text: string }[]) =>
    `The app could not read ${list(
      days.map(({ date, text }) => (text === '' ? shortDay(date) : `${shortDay(date)} (${text})`)),
      7,
    )}. Look at your rota and add these yourself.`,
  skipped: (number: number) =>
    `${some(number, 'event')} that ${number === 1 ? 'repeats' : 'repeat'} in an unusual way could not be read.`,
  save: (number: number) => (number === 0 ? 'Finish' : `Save ${some(number, 'change')}`),

  doneTitle: 'Done',
  done: (number: number) =>
    number === 0
      ? 'Your calendar already matched the rota.'
      : `${some(number, 'change')} saved. If something is wrong, use Undo on the calendar.`,
  patternTitle: 'Carry on with your pattern?',
  patternHelp: (name: string, from: string) =>
    `SocialCareKit was filling in “${name}” for you. This app can carry on from ${from}.`,
  carryOn: 'Carry on with it',
  carriedOn: 'Your pattern now fills in your calendar.',
  remindersHelp:
    'If the SocialCareKit app reminds you about shifts, turn that off there, or you will be reminded twice.',
  close: 'Go to my calendar',
} as const;
