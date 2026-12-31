import { render, screen } from '@testing-library/react-native';

import HomeScreen from '@/app/index';

test('the first screen names the app and says it is part of SocialCareKit', async () => {
  await render(<HomeScreen />);
  expect(screen.getByRole('header', { name: 'My Shift Work Calendar' })).toBeTruthy();
  expect(screen.getByText('Rota planner')).toBeTruthy();
  expect(screen.getByText(/Part of SocialCareKit/)).toBeTruthy();
});
