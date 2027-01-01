export const calendars = {
  title: 'Calendars and sharing',
  work: 'Work',
  madeBy: 'Added by My Shift Work Calendar. Changes made here are replaced by the app.',

  shareTitle: 'Put my shifts in a calendar',
  shareHelp:
    'Your shifts go into a calendar on this phone, such as Google, Apple or Outlook, and stay up to date. If you share that calendar, the people you share it with see your changes too.',
  never: 'Your pay, notes and pictures are never added.',
  choose: 'Choose a calendar',
  chosen: (title: string) => `Your shifts are in “${title}”.`,
  shownAs: 'What should each shift say?',
  shownAsHelp: 'Anyone who can see that calendar can read this.',
  shownAsChoices: { work: '“Work”', name: 'The shift type, such as Early' },
  stop: 'Stop and take my shifts out',
  stopTitle: 'Take your shifts out of this calendar?',
  stopDetail: 'Only events this app added are removed. Your rota here does not change.',
  stopYes: 'Take them out',
  range: 'It covers the next 12 months. Shifts more than a month old are left as they are.',

  showTitle: 'Show my other calendars',
  showHelp:
    'See your own events beside your shifts. They are only read on this phone, and are not saved in the app or its backups.',
  allow: 'Allow access to calendars',
  none: 'There are no calendars on this phone yet.',
  noneToChange:
    'There is no calendar on this phone that the app can add to. Add an account in your phone settings, or make a calendar in your calendar app.',

  denied: 'The app is not allowed to use your calendars. You can turn that on in phone settings.',
  gone: (title: string) => `The app cannot find “${title}” on this phone. Choose a calendar again.`,
  failed: 'The last update did not work. The app tries again each time you open it.',

  guideTitle: 'Share your rota with someone',
  guide: [
    'Make a new calendar for your shifts in your calendar app, such as “My rota”. Then you only share your shifts.',
    'Share that calendar with the person, using one of the guides below. Let them see all event details.',
    'Come back here, choose that calendar, and your shifts appear in it.',
    'Ask them to check that they can see a shift. Changes can take a while to reach them, depending on their calendar app.',
  ],
  guides: {
    google: 'How to share a Google calendar',
    apple: 'How to share an iCloud calendar',
    outlook: 'How to share an Outlook calendar',
  },
  event: (title: string, times: string | null) => `${title}, ${times ?? 'all day'}`,
} as const;
