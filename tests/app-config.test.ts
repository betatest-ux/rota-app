import app from '../app.json';
import { t } from '../src/i18n/en-GB';

const { expo } = app;

test('the app name matches everywhere', () => {
  expect(expo.name).toBe(t.app.name);
});

test('the app ID is the same on both platforms and never changes', () => {
  expect(expo.ios.bundleIdentifier).toBe('com.socialcarekit.myshiftworkcalendar');
  expect(expo.android.package).toBe('com.socialcarekit.myshiftworkcalendar');
});

test('Android backs up the rota', () => {
  expect(expo.android.allowBackup).toBe(true);
});
