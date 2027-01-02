import { readFileSync } from 'node:fs';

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

test('Android leaves out the folders that could push the rota over its backup limit', () => {
  const phone = readFileSync('src/services/calendar/phone.ts', 'utf8');
  const plugin = readFileSync('plugins/with-backup-rules.js', 'utf8');
  const folders = [...phone.matchAll(/Folder = \(name = '(\w+)'\)/g)].map(([, name]) => name);
  expect(folders.sort()).toEqual(['copies', 'pictures']);
  expect(plugin).toContain("const FOLDERS = ['pictures', 'copies']");
  expect(expo.plugins).toContain('./plugins/with-backup-rules');
});

test('Android does not download an emoji font when the app opens', () => {
  const plugin = readFileSync('plugins/with-no-font-download.js', 'utf8');
  expect(plugin).toContain('androidx.emoji2.text.EmojiCompatInitializer');
  expect(expo.plugins).toContain('./plugins/with-no-font-download');
});
