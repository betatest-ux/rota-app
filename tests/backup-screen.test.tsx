import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';

import BackupScreen from '@/app/backup';
import { BackupError } from '@/services/backup/errors';
import type { Importer } from '@/services/import/importer';
import type { Keeper } from '@/services/phone/keeper';
import type { Lock } from '@/services/lock/lock';
import { CalendarContext } from '@/services/calendar/CalendarProvider';
import { TroubleScreen } from '@/ui/TroubleScreen';

import { createTestPhone, removeTestFolders } from './support/backup';

let mockPicked: Uint8Array | null = null;
jest.mock('@/services/phone', () => ({ phone: {} }));
jest.mock('@/services/calendar/phone', () => ({
  pickBackup: async () => mockPicked,
  withTemporaryFile: jest.fn(),
}));
const mockInsets = { top: 0, right: 0, bottom: 0, left: 0 };
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual<object>('react-native-safe-area-context'),
  useSafeAreaInsets: () => mockInsets,
}));
afterAll(removeTestFolders);

async function show() {
  const notNeeded = { has: () => false, remember: () => undefined };
  const unused = {
    keeper: {} as Keeper,
    importer: {} as Importer,
    told: notNeeded,
    lock: {} as Lock,
  };
  const phone = { ...createTestPhone(), ...unused };
  const job = { name: 'Oak House', colour: '#000', nation: 'wales' as const, position: 0 };
  const add = (id: string) =>
    phone.store.change('add', () =>
      phone.store.save('job', { ...job, id, hours: 'fixed', payOptions: {} }),
    );
  add('one');
  await render(
    <CalendarContext.Provider value={phone}>
      <BackupScreen />
    </CalendarContext.Provider>,
  );
  return { ...phone, add };
}
const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));

it('keeps a backup file, and says plainly when it cannot be saved', async () => {
  const phone = await show();
  await press('Choose where to keep it');
  await waitFor(() => screen.getByText('Backed up.'));
  screen.getByText(/Your rota is kept in/);
  screen.getByText(/^Last backed up 1 January 2027/);
  phone.cloud.fails = new BackupError('noAccess');
  await press('Back up now');
  await waitFor(() => screen.getByText(/^Not backed up since 1 January 2027/));
  expect(screen.getAllByText(/cannot reach that file/).length).toBeGreaterThan(0);
});

it('shows what is in a backup before changing anything', async () => {
  const phone = await show();
  mockPicked = await phone.backups.makeFile();
  phone.add('two');
  await press('Open a backup file');
  await waitFor(() => screen.getByText('In this backup'));
  screen.getByText(/^0 shifts, 1 job, last changed 1 January 2027/);
  screen.getByText(/^On this phone now: 0 shifts, 2 jobs/);
  expect(phone.store.jobs()).toHaveLength(2);
  await press('Replace everything on this phone');
  await waitFor(() => screen.getByText(/^Restored/));
  expect(phone.store.jobs()).toHaveLength(1);
  screen.getByRole('button', { name: /before a restore$/ });
});

it('keeps messages in view however far down the button is', async () => {
  const phone = await show();
  await press('Choose where to keep it');
  await waitFor(() => screen.getByText('Backed up.'));
  expect(within(screen.getByTestId('page')).queryByText('Backed up.')).toBeNull();
  mockPicked = await phone.backups.makeFile();
  const before = screen.getByTestId('page');
  await press('Open a backup file');
  await waitFor(() => screen.getByText('In this backup'));
  // A new page, so it starts at the top.
  expect(screen.getByTestId('page')).not.toBe(before);
});

it('asks for the passphrase, and refuses the wrong one', async () => {
  const phone = await show();
  await phone.backups.setPassphrase('blue door');
  mockPicked = await phone.backups.makeFile();
  await press('Open a backup file');
  const field = await waitFor(() => screen.getByLabelText('Passphrase'));
  await fireEvent.changeText(field, 'red door');
  await press('Open it');
  await waitFor(() => screen.getByText(/passphrase does not open/));
  await fireEvent.changeText(screen.getByLabelText('Passphrase'), 'blue door');
  await press('Open it');
  await waitFor(() => screen.getByText('In this backup'), { timeout: 4000 });
});

it('does not accept a short passphrase or two that differ', async () => {
  const phone = await show();
  await press('Set a passphrase');
  const type = async (first: string, second: string) => {
    await fireEvent.changeText(screen.getByLabelText('Passphrase'), first);
    await fireEvent.changeText(screen.getByLabelText('Type it again'), second);
    await press('Save the passphrase');
  };
  await type('short', 'short');
  screen.getByText(/at least 8 characters/);
  await type('blue door 7', 'blue door 8');
  screen.getByText('Those two are not the same.');
  expect(phone.backups.status().hasPassphrase).toBe(false);
  await type('blue door 7', 'blue door 7');
  await waitFor(() => expect(phone.backups.status().hasPassphrase).toBe(true));
});

it('offers the newest copies when the rota is damaged, and moves on if one is unusable', async () => {
  const copies = [
    { file: 'b', at: Date.UTC(2027, 0, 2, 9), reason: 'daily' as const },
    { file: 'a', at: Date.UTC(2027, 0, 1, 9), reason: 'daily' as const },
  ];
  const startAgain = jest.fn((copy: { file: string } | null) => {
    if (copy?.file === 'b') throw new BackupError('damaged');
  });
  const trouble = { problem: 'damaged' as const, copies, startAgain, tryAgain: jest.fn() };
  await render(<TroubleScreen {...trouble} />);
  await press(/^Use the copy from 2 January 2027/);
  screen.getByText(/copy from 2 January 2027.* cannot be used/);
  await press(/^Use the copy from 1 January 2027/);
  expect(startAgain).toHaveBeenLastCalledWith(copies[1]);
});
