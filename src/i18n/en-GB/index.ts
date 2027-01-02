import type { Difference } from '@/db/merge';
import type { Summary } from '@/db/contents';
import type { CopyReason } from '@/services/backup/copies';
import type { BackupProblem } from '@/services/backup/errors';
import type { OpenProblem } from '@/services/calendar/open';

import {
  calendar,
  edit,
  kinds,
  more,
  nations,
  search,
  setup,
  starterNames,
  statuses,
} from './calendar';
import * as dates from './dates';
import { checkWords, happened, hours, nextSteps, payPeriods } from './hours';
import { icons } from './icons';
import { calendars } from './calendars';
import { importing } from './import';
import { leave } from './leave';
import { patterns } from './patterns';
import { reminders } from './reminders';
import { pay } from './pay';
import { optionalAd } from './optional-ad';
import { reports, sharing, together } from './share';
import { lock } from './lock';
import { updates } from './updates';
import { undoLabels } from './undo';
import { widget } from './widget';

const when = (at: number) =>
  new Date(at).toLocaleString('en-GB', {
    timeZone: 'Europe/London',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
const count = (number: number, one: string, many = `${one}s`) =>
  `${number.toLocaleString('en-GB')} ${number === 1 ? one : many}`;
const contents = ({ shifts, jobs, lastChangedAt }: Summary) =>
  `${count(shifts, 'shift')}, ${count(jobs, 'job')}${
    lastChangedAt === null ? '' : `, last changed ${when(lastChangedAt)}`
  }.`;
const backupProblems: Record<BackupProblem, string> = {
  notABackup: 'That is not a My Shift Work Calendar backup. Nothing was changed.',
  damaged: 'That backup is damaged, so it was not used. Nothing was changed.',
  newerVersion: 'That backup is from a newer version of the app. Update the app, then try again.',
  needsPassphrase: 'That backup needs its passphrase.',
  wrongPassphrase: 'That passphrase does not open this backup. Nothing was changed.',
  noCopy:
    'The app could not make a safety copy first, so nothing was changed. Your phone may be full.',
  noAccess: 'The app cannot reach that file any more. Choose where to keep your backup again.',
  notSaved: 'That did not work. Your rota is safe on this phone. Please try again.',
};
const copyReasons: Record<CopyReason, string> = {
  daily: 'daily copy',
  update: 'before an app update',
  restore: 'before a restore',
  import: 'before an import',
  pattern: 'before a pattern change',
};
const openProblems: Record<OpenProblem, string> = {
  damaged: 'The file that holds your rota is damaged.',
  newerVersion: 'Your rota was saved by a newer version of the app. Update the app to open it.',
  noCopy:
    'The app needs to update your rota but could not make a safety copy first. Your phone may be full. Free some space, then try again.',
  failed: 'Something went wrong. Your rota has not been changed.',
};

/** Words for the last thing done. An older or newer version may have saved one we do not know. */
const lastChange = (label: string) =>
  (undoLabels as Record<string, string>)[label] ?? 'last change';

// Every visible string lives in this folder. Plain British English: "rota", not "roster".
export const t = {
  when,
  lastChange,
  dates,
  icons,
  patterns,
  pay,
  leave,
  reminders,
  calendars,
  importing,
  sharing,
  reports,
  together,
  optionalAd,
  updates,
  lock,
  ...{ hours, checkWords, nextSteps, happened, payPeriods },
  ...{ calendar, edit, setup, search, more, kinds, statuses, nations, starterNames },
  app: {
    name: 'My Shift Work Calendar',
    tagline: 'Rota planner',
    home: 'Home',
    partOf: 'Part of SocialCareKit, free tools for UK care staff.',
    visitSite: 'Visit SocialCareKit',
  },
  failed: {
    title: 'This page stopped working',
    text: 'Your rota is safe. Go back, or try again. If it keeps happening, you can open an earlier copy in Backup.',
  },
  trouble: {
    title: 'Your rota could not be opened',
    ...openProblems,
    tryAgain: 'Try again',
    copies: 'Copies on this phone',
    copiesHelp: 'The newest is first. Changes made after a copy are not in it.',
    noCopies: 'There are no copies on this phone.',
    useCopy: (at: string) => `Use the copy from ${at}`,
    copyDamaged: (at: string) => `The copy from ${at} cannot be used. Try an older one.`,
    startEmptyHelp:
      'If you have a backup file, start with an empty rota. You can then open the file from Backup. The damaged rota is kept, not deleted.',
    startEmpty: 'Start with an empty rota',
  },
  backup: {
    title: 'Backup',
    open: 'Back up or restore',
    working: 'Working…',
    done: 'Backed up.',
    remind:
      'Your rota has not been backed up for a while. If you lose your phone, you could lose it.',
    remindLater: 'Not now',
    fileTitle: 'Keep a backup file',
    fileHelp:
      'Choose a place, such as Google Drive or iCloud Drive. The app saves your rota there again each time you leave the app after changing something.',
    fileChosen: (name: string) => `Your rota is kept in “${name}”.`,
    lastSaved: (at: number, outOfDate: boolean) =>
      `Last backed up ${when(at)}.${outOfDate ? ' You have made changes since.' : ''}`,
    notSince: (at: number | null) =>
      at === null ? 'Not backed up yet.' : `Not backed up since ${when(at)}.`,
    choose: 'Choose where to keep it',
    chooseAnother: 'Choose another place',
    now: 'Back up now',
    stop: 'Stop using this file',
    stopped: 'The app will not save to that file any more. The file has not been deleted.',
    passphraseTitle: 'Passphrase',
    passphraseHelp:
      'Anyone who gets hold of your backup file can read your rota and pay. A passphrase stops that. If you forget it, nobody can open the file, including us.',
    passphraseOn: 'New backups need your passphrase to open. Write it down somewhere safe.',
    passphrase: 'Passphrase',
    passphraseAgain: 'Type it again',
    passphraseShort: (length: number) =>
      `Use at least ${length} characters. Three words work well.`,
    passphraseDifferent: 'Those two are not the same.',
    passphraseSet: 'Set a passphrase',
    passphraseChange: 'Change the passphrase',
    passphraseSave: 'Save the passphrase',
    passphraseSaved: 'Saved. Older backups still need the passphrase they were made with.',
    passphraseRemove: 'Stop using a passphrase',
    passphraseRemoved: 'New backups will not need a passphrase.',
    shareTitle: 'Send a copy',
    shareHelp: 'Send a backup to yourself, or save it somewhere else.',
    share: 'Send a copy',
    restoreTitle: 'Restore',
    restoreHelp: 'You will see what is in the backup before anything changes.',
    openFile: 'Open a backup file',
    unlock: 'Open it',
    previewTitle: 'In this backup',
    summary: contents,
    onThisPhone: (summary: Summary) => `On this phone now: ${contents(summary)}`,
    difference: ({ added, changed, removed }: Difference) =>
      added + changed + removed === 0
        ? 'No shifts on this phone will change.'
        : `On this phone: ${count(added, 'shift')} added, ${changed.toLocaleString('en-GB')} changed, ${removed.toLocaleString('en-GB')} removed.`,
    merge: 'Merge the two',
    mergeHelp: 'Keeps what is on both. Where they differ, the latest change is used.',
    replace: 'Replace everything on this phone',
    replaceHelp: 'This phone will match the backup exactly. A copy is made first.',
    restored: 'Restored. A copy of what was here before is below.',
    cancel: 'Cancel',
    problems: backupProblems,
    copiesTitle: 'Copies on this phone',
    copiesHelp:
      'Made for you every day you make changes. They go if you lose the phone or delete the app.',
    copy: (at: number, reason: CopyReason) => `${when(at)}, ${copyReasons[reason]}`,
  },
  widget,
  checks: {
    title: 'Phone checks',
    open: 'Open phone checks',
    intro: 'These test what only a real phone can show. This screen is not in the finished app.',
    run: 'Run',
    working: 'Working…',
    time: 'Clock changes',
    timePass: (count: number) => `Passed: all ${count} shift lengths are right.`,
    timeFail: (names: string) => `Failed: ${names}`,
    rules: 'Pay and hours',
    rulesPass: (count: number) => `Passed: all ${count} worked examples are right.`,
    database: 'Database survives a restore',
    databaseFirst: (when: string) =>
      `First saved ${when}. After a restore, this date must not change.`,
    backup: 'Backup and restore',
    backupHint: 'Uses a made-up rota, not yours. It can take a minute.',
    backupPass: (seconds: number) =>
      `Passed: five years and three jobs moved exactly, in ${seconds} seconds.`,
    failed: (reason: string) => `Failed: ${reason}`,
  },
} as const;
