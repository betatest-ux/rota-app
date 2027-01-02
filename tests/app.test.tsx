import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';

import { AppState } from 'react-native';

import type { Sql } from '@/db/sql';
import { createStore } from '@/db/store';

import { openNodeSqlite } from './support/node-sqlite';

/* The whole app, with its real screens and a real database. Only the phone is pretend. */

let mockRota: Sql;
jest.mock('@/services/calendar/phone', () => {
  let ids = 0;
  const folder = { list: () => [], path: String, rename: jest.fn(), remove: jest.fn() };
  return {
    newId: () => `id-${++ids}`,
    openRota: () => mockRota,
    copyFolder: () => folder,
    pictureFolder: () => ({ read: async () => null, has: () => false }),
    listPictures: () => [],
    pictureUri: (file: string) => `file:///${file}`,
    keepPicture: async () => 'kept.jpg',
    phoneCrypto: {},
    chosenFile: {},
  };
});
const mockBells = new Map<string, { title: string; body: string; at: number; loud: boolean }>();
const mockEvents: { id: string; title: string; notes: string; start: number; end: number }[] = [];
jest.mock('@/services/phone', () => ({
  onReminderTapped: () => () => undefined,
  phone: {
    notices: {
      waiting: async () => [...mockBells.keys()],
      set: async (id: string, notice: never) => void mockBells.set(id, notice),
      cancel: async (id: string) => void mockBells.delete(id),
    },
    ...{ alarms: async () => null, idFor: async (key: string) => key, loudness: 'android' },
    ...{ remindersAllowed: async () => true, askForReminders: async () => true },
    ...{ showWidgets: () => undefined, canAddWidgets: false },
    calendars: {
      ...{ allowed: async () => true, ask: async () => true },
      list: async () => [
        { id: '1', title: 'Family', account: 'me', colour: '#000000', canChange: true },
        { id: '2', title: 'Swimming club', account: 'me', colour: '#000000', canChange: false },
      ],
      events: async (id: string) =>
        id === '1'
          ? mockEvents
          : [
              {
                ...{ id: 'swim', title: 'Swimming', notes: '', days: null, colour: '#000000' },
                start: Date.parse('2027-01-06T18:00:00Z'),
                end: Date.parse('2027-01-06T19:00:00Z'),
              },
            ],
      add: async (_: string, event: never) => void mockEvents.push(event),
      change: async () => undefined,
      remove: async () => undefined,
    },
  },
}));
const mockFiles = { bytes: new Uint8Array(), forgotten: [] as string[], sent: [] as unknown[] };
jest.mock('@/services/files', () => {
  const chosen = async () => ({ url: 'file:///rota', name: 'rota' });
  return {
    files: {
      ...{ takePicture: chosen, choosePicture: chosen, chooseFile: chosen },
      bytes: async () => mockFiles.bytes,
      forget: (url: string) => void mockFiles.forgotten.push(url),
      share: async (...sent: unknown[]) => void mockFiles.sent.push(sent),
      shareText: async (text: string) => void mockFiles.sent.push([text]),
      print: async (html: string) => html,
    },
  };
});
// Counts as used the moment anything loads it.
const mockAds = { used: 0, result: 'watched' };
jest.mock('react-native-google-mobile-ads', () => {
  mockAds.used++;
  const listeners = new Map<string, () => void>();
  const ad = {
    addAdEventListener: (event: string, listener: () => void) => {
      listeners.set(event, listener);
      return () => undefined;
    },
    load: () => listeners.get(mockAds.result === 'none' ? 'error' : 'loaded')!(),
    show: async () => {
      if (mockAds.result === 'watched') listeners.get('earned')!();
      listeners.get('closed')!();
    },
  };
  return {
    __esModule: true,
    default: () => ({ setRequestConfiguration: async () => undefined, initialize: async () => [] }),
    AdsConsent: {
      gatherConsent: async () => ({
        ...{ canRequestAds: true, privacyOptionsRequirementStatus: 'REQUIRED' },
      }),
    },
    AdsConsentPrivacyOptionsRequirementStatus: { REQUIRED: 'REQUIRED' },
    ...{ MaxAdContentRating: {}, AgeRestrictedTreatment: {} },
    RewardedAd: { createForAdRequest: () => ad },
    RewardedAdEventType: { LOADED: 'loaded', EARNED_REWARD: 'earned' },
    AdEventType: { CLOSED: 'closed', ERROR: 'error' },
  };
});
const mockStore = { decision: 'none', online: true, started: 0, signal: (_: boolean) => undefined };
jest.mock('@/services/updates', () => {
  const { createUpdates } = jest.requireActual<typeof import('@/services/updates/watcher')>(
    '@/services/updates/watcher',
  );
  let updates: ReturnType<typeof createUpdates>;
  const make = () =>
    createUpdates({
      store: {
        online: async () => mockStore.online,
        onOnlineChange: (listener) => {
          mockStore.signal = (online) => void listener(online);
          return () => undefined;
        },
        check: async () => ({ decision: mockStore.decision as 'none', interrupted: false }),
        start: async () => ++mockStore.started > 0,
      },
      now: () => Date.now(),
    });
  return {
    get updates() {
      return (updates ??= make());
    },
    mockNew: () => (updates = make()),
  };
});
const mockLock = { answer: 'yes' };
jest.mock('@/services/lock', () => ({ lockPort: { ask: async () => mockLock.answer } }));
jest.mock('@/services/backup/copies', () => ({
  ...jest.requireActual<object>('@/services/backup/copies'),
  takeDailyCopy: () => null,
  takeCopy: () => null,
}));
jest.mock('@/probes/probes', () => ({ probes: [] }));
jest.mock('@/ui/TimeField', () => {
  const { Field } = jest.requireActual<typeof import('@/ui/Field')>('@/ui/Field');
  const Typed = (props: { label: string; value: string; onChange: (value: string) => void }) => (
    <Field label={props.label} value={props.value} onChangeText={props.onChange} />
  );
  return { TimeField: Typed, DateField: Typed };
});
const mockChosen = { canceled: false, assets: [{ uri: 'file:///chosen.jpg' }] };
jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: async () => ({ granted: false }),
  launchImageLibraryAsync: async () => mockChosen,
}));

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2027-01-06T10:00:00Z') });
  mockRota = openNodeSqlite();
  mockBells.clear();
  mockStore.decision = 'none';
  jest.requireMock<{ mockNew: () => void }>('@/services/updates').mockNew();
  mockEvents.length = 0;
  Object.assign(mockFiles, { forgotten: [], sent: [] });
});
afterEach(() => jest.useRealTimers());
// No screen but the optional ad may use the internet (PLAN.md section 10). On a phone this is
// checked again by counting what the app has sent: scripts/android-emulator-checks.sh.
const network = ['fetch', 'XMLHttpRequest', 'WebSocket'].map((name) => {
  const used = jest.fn(() => {
    throw new Error(`${name} was used`);
  });
  Object.defineProperty(globalThis, name, { value: used, configurable: true, writable: true });
  return used;
});
afterEach(() => network.forEach((used) => expect(used).not.toHaveBeenCalled()));

const store = () => createStore({ sql: mockRota, now: Date.now });
const shifts = () => store().shiftsBetween('2027-01-01', '2027-12-31');
const press = (name: string | RegExp, role = 'button') =>
  fireEvent.press(screen.getByRole(role, { name }));
const mockAppState = jest.spyOn(AppState, 'addEventListener');
/** As if the user had been in another app and came back. */
const openedAgain = () =>
  mockAppState.mock.calls.forEach(([event, listener]) => event === 'change' && listener('active'));
/** Months to each side are ready for a swipe, but hidden. */
const day = (number: number) => new RegExp(`^\\w+ ${number} January`);

const openTab = (name: string) => fireEvent.press(screen.getByText(name));

async function openApp() {
  await renderRouter('./src/app');
  await act(async () => jest.runOnlyPendingTimers());
}
/** The month only draws once it knows how wide it is. */
const layOut = async () => {
  const weekdays = screen.getByText('Mon', { includeHiddenElements: true });
  await fireEvent(weekdays.parent!.parent!, 'layout', {
    nativeEvent: { layout: { width: 350, height: 500, x: 0, y: 0 } },
  });
};
async function setUp() {
  await openApp();
  await fireEvent.changeText(screen.getByLabelText('Job or workplace'), 'Oak House');
  await press('Next');
  await press('Next');
  await press('No, I will add shifts myself');
  await act(async () => jest.runOnlyPendingTimers());
  await layOut();
}

it('starts by saying what it is, and that it is part of SocialCareKit', async () => {
  await openApp();
  screen.getByRole('header', { name: 'My Shift Work Calendar' });
  screen.getByText('Rota planner');
  screen.getByText(/Part of SocialCareKit/);
  screen.getByRole('button', { name: 'I have a backup' });
});

it('gets a new user to a full month in a few taps', async () => {
  await setUp();
  expect(store().jobs()).toMatchObject([{ name: 'Oak House', nation: 'england' }]);
  let taps = 0;
  const tap = async (name: string | RegExp, role?: string) => {
    taps++;
    await press(name, role);
  };
  await tap('Add shifts');
  for (const date of [7, 8, 11, 12]) await tap(day(date));
  await tap('Waking night', 'radio');
  for (const date of [15, 16, 19, 20]) await tap(day(date));
  await tap('Late', 'radio');
  for (const date of [23, 24, 27, 28]) await tap(day(date));
  await tap('Done');
  expect(shifts()).toHaveLength(12);
  // One to start, one for each shift, one for each type, one to finish.
  expect(taps).toBe(16);
  screen.getByRole('button', { name: /^Next shift: Early, Thursday 7 January, 7am to 2.30pm/ });
  screen.getByRole('button', {
    name: /^Friday 15 January, Waking night, 9pm to 7am$/,
  });
  await press('Undo: change on a day');
  expect(shifts()).toHaveLength(11);
});

it('saves a longer duty with a note, and asks before losing changes', async () => {
  await setUp();
  await press('Add a shift');
  await press(/^Sleep-in/, 'radio');
  await press('Add another part');
  screen.getByText('Lasts 12 hours 30 minutes.');
  // Once under the notes, and once by the pictures.
  expect(screen.getAllByText("Don't include residents' names or details.")).toHaveLength(2);
  await fireEvent.changeText(screen.getByLabelText('Private notes'), 'Bring the keys');
  await press('Save');
  await act(async () => jest.runOnlyPendingTimers());
  expect(shifts()).toMatchObject([
    { date: '2027-01-06', note: 'Bring the keys', segments: [{ kind: 'sleep_in' }, {}] },
  ]);
  // Times that cannot be right are never saved.
  await press(/^Sleep-in, 10.30pm to 11am, has a note/);
  await press('Breaks and pay, Part 1');
  await fireEvent.changeText(screen.getByLabelText('Unpaid break, in minutes'), '9999');
  screen.getByText(/do not fit together/);
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
});

it('says why it needs the camera permission, and keeps a chosen picture', async () => {
  await setUp();
  await press('Add a shift');
  await press('Take a picture');
  screen.getByText(/not allowed to use the camera/);
  await press('Choose a picture');
  screen.getByRole('imagebutton', { name: 'Picture 1' });
  await press('Save');
  const [shift] = shifts();
  expect(store().pictures(shift!.id)).toMatchObject([{ file: 'kept.jpg' }]);
});

it('copies selected days somewhere else', async () => {
  await setUp();
  await press('Add shifts');
  await press(day(7));
  await press(day(8));
  await press('Done');
  await press('Select days');
  await press(day(7));
  await press(day(8));
  screen.getByText('2 days');
  await press('Copy');
  await press(day(21));
  screen.getByText('2 shifts added.');
  expect(shifts().map(({ date }) => date.slice(8))).toEqual(['07', '08', '21', '22']);
});

it('warns about a clash with another job', async () => {
  await setUp();
  await press('Add shifts');
  await press(day(7));
  await press('Done');
  await openTab('More');
  await press('Jobs');
  await press('Add a job');
  await fireEvent.changeText(screen.getByLabelText('Job or workplace'), 'Elm Lodge');
  await press('Save');
  await act(async () => jest.runOnlyPendingTimers());
  await act(async () => router.back());
  await openTab('Calendar');
  await press('Add a shift');
  await press('Elm Lodge', 'radio');
  await fireEvent.changeText(screen.getByLabelText('Date'), '2027-01-07');
  screen.getByText(/^This overlaps Early, Oak House, 7am to 2.30pm \(Thu 7 Jan\)\./);
});

it('has SocialCareKit in More, and its own job, shift type and about pages', async () => {
  await setUp();
  await openTab('More');
  screen.getByRole('link', { name: 'Visit SocialCareKit' });
  await press('About this app');
  await act(async () => jest.runOnlyPendingTimers());
  screen.getByText(/SocialCareKit gives UK social care staff free tools/);
});

it('adds a shift type of your own, which can then be painted', async () => {
  await setUp();
  await openTab('More');
  await press('Shift types');
  await press('Add a shift type');
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  await fireEvent.changeText(screen.getByLabelText('Name'), 'Twilight');
  await fireEvent.changeText(screen.getByLabelText('Short code'), 'TW');
  await press('Plum', 'radio');
  await press('Icon, Star');
  await press('Moon');
  await press('Save');
  await act(async () => jest.runOnlyPendingTimers());
  expect(store().shiftTypes().at(-1)).toMatchObject({
    ...{ name: 'Twilight', shortCode: 'TW', colour: '#8f2d56', icon: 'moon' },
  });
  within(screen.getByRole('button', { name: /^Twilight/ })).getByText('TW');
});

it('sets up a pattern, shows what it will do, changes it, and undoes it', async () => {
  await openApp();
  await fireEvent.changeText(screen.getByLabelText('Job or workplace'), 'Oak House');
  await press('Next');
  await press('Next');
  await press('Yes, set up my pattern');
  await act(async () => jest.runOnlyPendingTimers());
  await press('4 on, 4 off, Repeats every 8 days');
  screen.getByText('About 26 hours 15 minutes a week on average, with breaks and sleep-ins.');
  // Two earlies, then two nights.
  await press('Waking night', 'radio');
  await press('Day 3, Early');
  await press('Day 4, Early');
  // Today is the second day of it.
  await press('One on');
  screen.getByText('Day 2 of 8');
  screen.getByLabelText(/^Wednesday 6 January, Early, new$/);
  screen.getByLabelText(/^Thursday 7 January, Waking night, new$/);
  expect(shifts()).toEqual([]);
  await press('Add to my rota');
  await act(async () => jest.runOnlyPendingTimers());
  const planned = shifts();
  expect(planned.slice(0, 4).map(({ date }) => date.slice(5))).toEqual([
    ...['01-06', '01-07', '01-08', '01-13'],
  ]);

  await openTab('More');
  await press('Patterns');
  await press('4 on, 4 off, Repeats every 8 days');
  await act(async () => jest.runOnlyPendingTimers());
  await press('Late', 'radio');
  await press('Day 1, Early');
  await act(async () => jest.runOnlyPendingTimers());
  screen.getByText('Nothing before Thursday 7 January changes.');
  screen.getByText(/^\d+ shifts changed\.$/);
  await press('Change my rota');
  await act(async () => jest.runOnlyPendingTimers());
  const late = shifts().find(({ date }) => date === '2027-01-13')!;
  expect(late).toMatchObject({ shiftTypeId: 'starter-late', history: [{ status: 'planned' }] });
  store().undo();
  expect(shifts().map(({ id, shiftTypeId }) => [id, shiftTypeId])).toEqual(
    planned.map(({ id, shiftTypeId }) => [id, shiftTypeId]),
  );
});

it('stops a pattern, and makes new times reach the shifts to come', async () => {
  await setUp();
  await openTab('More');
  await press('Patterns');
  screen.getByText('You have no patterns yet.');
  await press('Add a pattern');
  await press('2 on, 2 off, Repeats every 4 days');
  await press('Add to my rota');
  await act(async () => jest.runOnlyPendingTimers());

  await press('2 on, 2 off, Repeats every 4 days');
  await act(async () => jest.runOnlyPendingTimers());
  await press('Stop this pattern');
  await fireEvent.changeText(screen.getByLabelText('First day without it'), '2027-01-15');
  await act(async () => jest.runOnlyPendingTimers());
  await fireEvent.press(screen.getAllByRole('button', { name: 'Stop this pattern' }).at(-1)!);
  await act(async () => jest.runOnlyPendingTimers());
  screen.getByText('Repeats every 4 days · Stops on Friday 15 January');
  expect(shifts().map(({ date }) => date.slice(8))).toEqual(['06', '07', '10', '11', '14']);
});

const shiftOn = (date: string, start: string, end: string, more = {}) => {
  const rota = store();
  const segments = [{ kind: 'work' as const, start, end, ...more }];
  rota.change('add', () =>
    rota.save('shift', {
      ...{ id: `test-${date}`, jobId: rota.jobs()[0]!.id, date, shiftTypeId: null },
      ...{ status: 'planned', origin: 'manual', segments, userEdited: true },
    }),
  );
};
const reopen = async () => {
  await screen.unmount();
  await openApp();
};

it('adds up the week, and lets a shift say what really happened', async () => {
  await setUp();
  shiftOn('2027-01-04', '07:00', '14:30', { unpaidBreakMinutes: 30 });
  shiftOn('2027-01-08', '07:00', '14:30', { unpaidBreakMinutes: 30 });
  await reopen();
  await openTab('Hours');
  expect(screen.getAllByText('14 hours')).not.toHaveLength(0);
  screen.getByText('2 shifts');

  await act(async () => router.push('/shift/test-2027-01-04'));
  await press('45 minutes', 'radio');
  await fireEvent(screen.getByRole('switch', { name: 'I missed my break' }), 'valueChange', true);
  await press('Save');
  expect(shifts()[0]).toMatchObject({
    status: 'worked',
    actualSegments: [{ end: '15:15', unpaidBreakMinutes: 0 }],
  });
  expect(screen.getAllByText('15 hours 15 minutes')).not.toHaveLength(0);
  screen.getByText('1 shift did not go to plan: 1 hour 15 minutes more paid time.');
});

it('points out a short rest and explains it, and can be told to stop', async () => {
  await setUp();
  shiftOn('2027-01-07', '14:00', '22:00', { unpaidBreakMinutes: 30 });
  shiftOn('2027-01-08', '07:00', '14:30', { unpaidBreakMinutes: 30 });
  await reopen();
  await openTab('Hours');
  await press(/^Rest between shifts, Fri 8 Jan: 9 hours between these shifts/);
  screen.getByText('Why am I seeing this?');
  screen.getByText(/right to 11 hours of rest/);
  screen.getByRole('link', { name: /Acas: 0300 123 1100/ });
  await press('Stop showing this check');
  expect(screen.queryByText(/Rest between shifts/)).toBeNull();
  screen.getByText('Nothing stands out.');
});

it('warns about a short rest before a shift is saved', async () => {
  await setUp();
  shiftOn('2027-01-07', '14:00', '22:00', { unpaidBreakMinutes: 30 });
  await reopen();
  await act(async () => router.push('/shift/new?date=2027-01-08'));
  screen.getByRole('button', { name: /^Rest between shifts/ });
});

it('estimates pay, and finds the shift missing from a payslip', async () => {
  await setUp();
  const work = (start: string, end: string) => [{ kind: 'work' as const, start, end }];
  const rota = store();
  rota.change('shift', () => {
    const jobId = rota.jobs()[0]!.id;
    const shift = {
      jobId,
      status: 'worked' as const,
      origin: 'manual' as const,
      userEdited: false,
    };
    rota.save('shift', {
      ...shift,
      id: 'mon',
      date: '2027-01-04',
      segments: work('08:00', '16:00'),
    });
    rota.save('shift', {
      ...shift,
      id: 'sun',
      date: '2027-01-03',
      segments: work('08:00', '14:00'),
    });
  });
  await openTab('Pay');
  await press('Set up my pay');
  await press('Add an hourly rate');
  await fireEvent.changeText(screen.getByLabelText('Pounds an hour'), '12.x');
  expect(screen.getByText('Enter an amount, such as 12.71.')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Pounds an hour'), '13');
  expect(screen.getByLabelText('Starts on').props.value).toBe('2027-01-03');
  await press('Save');
  await press('Add extra pay');
  await press('Sundays', 'radio');
  await fireEvent.changeText(screen.getByLabelText('Extra pounds an hour'), '1.50');
  expect(screen.getByText('£1.50 an hour more, Sundays')).toBeTruthy();
  await press('Save');
  await act(async () => router.back());
  expect(screen.getByText('£191.00')).toBeTruthy();
  expect(screen.getByText(/^Nothing stands out. £13.00 an hour on average/)).toBeTruthy();

  await press('Check my payslip');
  await fireEvent.changeText(screen.getByLabelText('Gross pay'), '87.00');
  expect(screen.getByText(/£104.00 less than the app expects/)).toBeTruthy();
  expect(screen.getByText(/the pay for this shift, so it may have been missed/)).toBeTruthy();
  expect(screen.getByRole('button', { name: /^Monday 4 January 2027/ })).toBeTruthy();
  await press('Add a deduction');
  await fireEvent.changeText(screen.getByLabelText('Name, such as Tax'), 'Tax');
  await fireEvent.changeText(screen.getByLabelText('Amount'), '7');
  await fireEvent.changeText(screen.getByLabelText('Net pay'), '79');
  expect(screen.getByText(/comes to £80.00/)).toBeTruthy();
  await press('Save');
  expect(screen.getByText('Payslip saved: £87.00')).toBeTruthy();
});

it('keeps track of leave, books the longest break, and logs sickness', async () => {
  await setUp();
  const rota = store();
  rota.change('shift', () => {
    const job = rota.jobs()[0]!;
    rota.save('job', { ...job, contractedWeeklyMinutes: 2400 });
    for (const date of ['2027-01-04', '2027-02-10', '2027-02-20'])
      rota.save('shift', {
        ...{
          id: date,
          jobId: job.id,
          date,
          status: 'planned',
          origin: 'manual',
          userEdited: false,
        },
        segments: [{ kind: 'work', start: '08:00', end: '16:00' }],
      });
  });
  await openTab('Leave');
  await press('Set up my leave');
  await press('1 April', 'radio');
  await press('Save');
  expect(screen.getAllByText('224 hours')).toHaveLength(2);
  await press(/^Find the longest break/);
  await press('Later');
  await press('Up to 1', 'radio');
  await press(/^33 days off in a row/);
  expect(screen.getByText('This takes off 1 shift, 8 hours.')).toBeTruthy();
  expect(screen.getByText('You would have 216 hours left.')).toBeTruthy();
  await press('Save');
  await act(async () => router.back());
  expect(screen.getByText('216 hours')).toBeTruthy();
  expect(shifts().map(({ status }) => status)).toEqual(['planned', 'leave', 'planned']);

  await press('Record sickness');
  await fireEvent.changeText(screen.getByLabelText('First day off'), '2027-01-04');
  await press('Save');
  expect(screen.getByText('1 spell and 1 shift missed in the last 12 months.')).toBeTruthy();
});

/** The phone is brought up to date a moment after each change. */
const settle = () => act(async () => void (await jest.advanceTimersByTimeAsync(2000)));

it('sets a loud reminder for night shifts only', async () => {
  await setUp();
  const rota = store();
  const type = (code: string) => rota.shiftTypes().find(({ shortCode }) => shortCode === code)!;
  rota.change('shift', () => {
    for (const [date, code] of [
      ['2027-01-08', 'E'],
      ['2027-01-09', 'N'],
    ] as const)
      rota.save('shift', {
        ...{ id: date, jobId: rota.jobs()[0]!.id, date, status: 'planned', origin: 'manual' },
        ...{ shiftTypeId: type(code).id, segments: type(code).segments, userEdited: false },
      });
  });
  await openTab('More');
  await press('Reminders');
  await press(/^Before a shift/);
  await press('Only some types', 'radio');
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  await press('Waking night', 'checkbox');
  await press('2 hours', 'radio');
  screen.getByText('Next one: Saturday 9 January, 7pm. It will say “Waking night today”.');
  await fireEvent(screen.getByLabelText('Loud alarm'), 'valueChange', true);
  await press('Save');
  await settle();
  expect([...mockBells.values()]).toMatchObject([
    { title: 'Waking night today', body: '9pm to 7am. Oak House', loud: true, sound: 'beeps' },
  ]);
});

it('puts shifts in a shared calendar, and shows events from another', async () => {
  await setUp();
  await press('Add shifts');
  await press(day(8));
  await press('Done');
  await openTab('More');
  await press('Calendars and sharing');
  await settle();
  await press('Family, me');
  await settle();
  screen.getByText('Your shifts are in “Family”.');
  expect(mockEvents).toMatchObject([{ title: 'Work', start: Date.parse('2027-01-08T07:00:00Z') }]);
  await press('Swimming club, me', 'checkbox');
  await settle();
  await act(async () => router.back());
  await openTab('Calendar');
  screen.getByLabelText('Swimming, 18:00 to 19:00');
});

it('brings in a rota, asks once about codes, and says what changed the next time', async () => {
  await setUp();
  await openTab('More');
  await press('Bring in a rota');
  const choose = async (text: string) => {
    mockFiles.bytes = new TextEncoder().encode(text);
    await press('Choose a file');
    await act(async () => jest.runOnlyPendingTimers());
  };
  await choose('nothing here');
  screen.getByText(/could not find a rota there/);

  await choose('Name,Mon 11,Tue 12,Wed 13,Thu 14\nAmy Example,E,KT,OFF,\nBen Sample,L,L,E,E');
  await press(/^Amy Example, E, KT, OFF$/);
  screen.getByText('This rota is for 11 to 14 Jan 2027.');
  // It never guesses what a code means.
  expect(screen.getByRole('button', { name: '1 more answer needed' })).toBeDisabled();
  await press('A new shift type', 'radio');
  await fireEvent.changeText(screen.getByLabelText('Name of the shift type'), 'Kitchen');
  await press('See what changes');
  screen.getByRole('checkbox', { name: /^Mon 11 Jan: Early, 07:00 to 14:30 · New/ });
  expect(shifts()).toEqual([]);
  await press('Save 2 changes');
  expect(shifts()).toMatchObject([
    { date: '2027-01-11', origin: 'import' },
    { date: '2027-01-12', segments: [{ start: '09:00', end: '17:00' }] },
  ]);
  expect(mockFiles.forgotten).toEqual(['file:///rota', 'file:///rota']);
  await press('Go to my calendar');

  await openTab('More');
  await press('Bring in a rota');
  await choose('Name,Mon 11,Tue 12,Wed 13,Thu 14\nAmy Example,OFF,KT,E,\nBen Sample,L,L,E,E');
  await press('See what changes');
  screen.getByRole('checkbox', { name: /^Mon 11 Jan: Early, .* Moved to Wed 13 Jan$/ });
  screen.getByText('1 shift already right.');
  await press('Save 2 changes');
  expect(shifts().map(({ date }) => date.slice(8))).toEqual(['12', '13']);
});

it('shares a rota without pay, and makes a pay report only when asked', async () => {
  await setUp();
  await press('Add shifts');
  await press(day(7));
  await press('Done');
  await openTab('More');
  await press('Share my rota');
  await press('Message');
  expect(mockFiles.sent.at(-1)).toEqual([expect.stringContaining('Thu 7 Jan: Early, 07:00 to')]);
  await press('Picture');
  expect(mockFiles.sent.at(-1)).toEqual(['rota-2027-01-01.png', 'png', expect.any(String)]);
  await press('Spreadsheet');
  const sent = JSON.stringify(mockFiles.sent);
  expect(sent).not.toContain('£');
  await act(async () => router.back());
  await press('Hours and pay reports');
  await press('PDF');
  expect(mockFiles.sent.at(-1)).toEqual(['hours-2027-01-01.pdf', 'pdf', expect.any(String)]);
  await press('Hours and pay', 'radio');
  screen.getByText(/This report shows your pay/);
  await press('PDF');
  expect(mockFiles.sent.at(-1)).toEqual([
    ...['pay-2027-01-01.pdf', 'pdf'],
    expect.stringContaining('No hourly rate is set'),
  ]);
});

it('finds when two people are both off', async () => {
  await setUp();
  await press('Add shifts');
  await press(day(7));
  await press('Done');
  await openTab('More');
  await press('When are we both off?');
  // Sam works six days from the 6th to the 14th. The user works on the 7th.
  mockFiles.bytes = new TextEncoder().encode('MSWC1|2027-01-06|Sam|0700-1430|A.A..AAAA');
  await press('Open a file they sent');
  screen.getByText('Sam has been added.');
  screen.getByText('Saturday 9 January');
  expect(screen.queryByText('Thursday 7 January')).toBeNull();
  await press('Part of a day too', 'radio');
  expect(screen.getAllByText('14:30 to 23:00, 8 hours 30 minutes')).toHaveLength(7);
  await fireEvent.changeText(screen.getByLabelText('Your name'), 'Amy');
  await press('Send a file');
  expect(mockFiles.sent.at(-1)).toEqual([
    ...['my-rota.myshifts', 'myshifts'],
    expect.stringMatching(/^MSWC1\|2027-01-06\|Amy\|0700-1430\|\.A\.+$/),
  ]);
  await press('Show my code');
  screen.getByLabelText('A QR code with your rota in it');
  await press('Remove Sam');
  screen.getByText('Add someone below to see when you are both off.');
});

it('plays one ad only when asked, and nothing of it loads before that', async () => {
  await setUp();
  await openTab('More');
  await press('Optional video ad');
  await press('No thanks');
  await press('Optional video ad');
  expect(mockAds.used).toBe(0);
  mockAds.result = 'none';
  await press('Watch ad');
  screen.getByText('No ad available right now.');
  expect(mockAds.used).toBe(1);
  mockAds.result = 'left';
  await press('Watch ad');
  screen.getByText('The ad was not finished, so there is no badge.');
  expect(store().setting('adBadge', null)).toBeNull();
  mockAds.result = 'watched';
  await press('Watch ad');
  screen.getByText('Thank you. The badge is on your About page.');
  screen.getByRole('link', { name: 'Report this ad' });
  screen.getByRole('button', { name: 'Change what you agreed with Google' });
  expect(screen.queryByRole('button', { name: 'Watch ad' })).toBeNull();
  await act(async () => router.back());
  await press('About this app');
  screen.getByText('You watched a video ad on Wednesday 6 January 2027.');
});

it('asks for an update without hiding the next shift, and gives way when there is no signal', async () => {
  await setUp();
  await press('Add shifts');
  await press(day(7));
  await press('Done');
  mockStore.decision = 'needed';
  await act(async () => mockStore.signal(false));
  // Seven hours later the app is opened again.
  jest.setSystemTime(new Date('2027-01-06T17:00:00Z'));
  await act(async () => {
    openedAgain();
    await jest.advanceTimersByTimeAsync(0);
  });
  screen.getByText('Update needed');
  expect(screen.queryByRole('button', { name: 'Add shifts' })).toBeNull();
  screen.getByText('Early');
  screen.getByText(/^Tomorrow, 07:00/);
  await press('Back up my rota');
  screen.getByText('Choose where to keep it');
  await press('Back to the update');
  await press('Update now');
  expect(mockStore.started).toBe(1);
  screen.getByText('Update needed');
  await act(async () => mockStore.signal(false));
  expect(screen.queryByText('Update needed')).toBeNull();
  screen.getByRole('button', { name: 'Add shifts' });
});

it('tells somebody with an old phone once, and never blocks them', async () => {
  mockStore.decision = 'tooOld';
  await openApp();
  screen.getByText('This phone cannot get newer versions');
  await press('Carry on');
  screen.getByLabelText('Job or workplace');
});

it('locks the app if the user wants, and never for good', async () => {
  await setUp();
  await openTab('More');
  await press('Settings');
  await fireEvent(screen.getByRole('switch', { name: /^Lock this app/ }), 'valueChange', true);
  mockLock.answer = 'no';
  const comeBack = (minutes: number) =>
    act(async () => {
      const say = (state: 'active' | 'background') =>
        mockAppState.mock.calls.forEach(
          ([event, listener]) => event === 'change' && listener(state),
        );
      say('background');
      jest.setSystemTime(Date.now() + minutes * 60_000);
      say('active');
      await jest.advanceTimersByTimeAsync(0);
    });
  await comeBack(0.5);
  expect(screen.queryByText('Locked')).toBeNull();
  await comeBack(2);
  screen.getByText('Locked');
  expect(screen.queryByText('Lock this app')).toBeNull();
  await press('Unlock');
  screen.getByText('Locked');
  // The phone's PIN has been taken away, so there is nothing to ask for.
  mockLock.answer = 'impossible';
  await press('Unlock');
  expect(screen.queryByText('Locked')).toBeNull();
  screen.getByText('Lock this app');

  // A picture is shown in a window of its own, which has to be hidden too.
  mockLock.answer = 'yes';
  await fireEvent(screen.getByRole('switch', { name: /^Lock this app/ }), 'valueChange', true);
  await act(async () => router.push({ pathname: '/shift/[id]', params: { id: 'new' } }));
  await press('Choose a picture');
  await fireEvent.press(screen.getByRole('imagebutton', { name: 'Picture 1' }));
  screen.getByRole('button', { name: 'Remove picture' });
  mockLock.answer = 'no';
  await comeBack(2);
  expect(screen.queryByRole('button', { name: 'Remove picture' })).toBeNull();
  mockLock.answer = 'yes';
  await fireEvent.press(screen.getAllByRole('button', { name: 'Unlock' }).at(-1)!);
  await act(async () => jest.advanceTimersByTimeAsync(0));
  screen.getByRole('button', { name: 'Remove picture' });
});

const nonsense = ['nothing', '%27%3B--', '../../x', '999999999999'];
it.each([
  ...['shift', 'shift-type', 'appointment', 'job', 'pattern', 'pay-rule', 'time-off', 'reminder'],
  ...['payslip', 'my-leave', 'my-pay', 'leave-planner'],
])('a link to %s with nonsense in it changes nothing', async (route) => {
  await setUp();
  const saved = () => mockRota.getFirstSync('SELECT max(id) AS last FROM change_action');
  const before = saved();
  const junk = '?date=2027-99-99&start=x&end=%00&kind=x&jobId=x&from=x&to=x&job=x';
  for (const id of ['new', ...nonsense]) {
    for (const params of ['', junk]) {
      await act(async () => router.push(`/${route}/${encodeURIComponent(id)}${params}` as never));
      await act(async () => jest.advanceTimersByTimeAsync(0));
    }
  }
  expect(saved()).toEqual(before);
});

it('a page that goes wrong does not take the app with it', async () => {
  const quiet = jest.spyOn(console, 'error').mockImplementation(() => {});
  await setUp();
  // The same thing twice in a link comes as a list, which nothing expects.
  await act(async () => router.push('/pay-rule/new?job=a&job=b' as never));
  screen.getByText('This page stopped working');
  await act(async () => router.back());
  await act(async () => jest.advanceTimersByTimeAsync(0));
  screen.getByRole('button', { name: 'Add shifts' });
  quiet.mockRestore();
});
