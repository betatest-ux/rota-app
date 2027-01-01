import { render, screen } from '@testing-library/react-native';

import HomeScreen from '@/app/index';
import { CalendarContext } from '@/services/calendar/CalendarProvider';

import { createTestPhone, removeTestFolders } from './support/backup';

jest.mock('@/services/calendar/phone', () => ({}));
afterAll(removeTestFolders);

test('the first screen names the app and says it is part of SocialCareKit', async () => {
  await render(
    <CalendarContext.Provider value={createTestPhone()}>
      <HomeScreen />
    </CalendarContext.Provider>,
  );
  expect(screen.getByRole('header', { name: 'My Shift Work Calendar' })).toBeTruthy();
  expect(screen.getByText('Rota planner')).toBeTruthy();
  expect(screen.getByText(/Part of SocialCareKit/)).toBeTruthy();
});
