// Proves the boundary rules in eslint.config.js really block what they should.
// Runs with Node's own test runner, because ESLint cannot load its config inside Jest.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ESLint } from 'eslint';

const eslint = new ESLint({ cwd: process.cwd() });

async function blocked(filePath, code) {
  const [result] = await eslint.lintText(code, { filePath });
  return (result?.messages ?? []).some(({ ruleId }) => ruleId?.startsWith('no-restricted-'));
}
const load = (name) => `import * as x from '${name}';\nexport const y = x;\n`;

const mustBlock = [
  ['a widget importing by alias', 'src/widgets/a.ts', load('@/i18n/en-GB')],
  ['the domain importing React Native', 'src/domain/pay/a.ts', load('react-native')],
  ['the domain importing Expo', 'src/domain/pay/a.ts', load('expo-sqlite')],
  ['the domain importing the database', 'src/domain/pay/a.ts', load('@/db/client')],
  ['the domain climbing to the database', 'src/domain/pay/a.ts', load('../../db/client')],
  ['the domain importing drizzle', 'src/domain/pay/a.ts', load('drizzle-orm')],
  [
    'a screen importing the ads library',
    'src/app/index.tsx',
    load('react-native-google-mobile-ads'),
  ],
  ['another screen importing the ads service', 'src/app/index.tsx', load('@/services/ads')],
  [
    'the ad screen skipping the ads service',
    'src/app/optional-ad.tsx',
    load('react-native-google-mobile-ads'),
  ],
  ['a purchase library in a screen', 'src/app/index.tsx', load('expo-iap')],
  [
    'a purchase library in the ads service',
    'src/services/ads/index.ts',
    load('react-native-purchases'),
  ],
  [
    'network use outside the update check',
    'src/services/backup.ts',
    "void fetch('https://a.b');\n",
  ],
];
const mustAllow = [
  ['a widget importing by relative path', 'src/widgets/a.ts', load('../i18n/en-GB')],
  ['the domain using its own files', 'src/domain/pay/a.ts', load('../time/london')],
  ['the domain using the rules', 'src/domain/pay/a.ts', load('@/rules')],
  ['the domain using dates', 'src/domain/pay/a.ts', load('temporal-polyfill')],
  ['the ad screen using the ads service', 'src/app/optional-ad.tsx', load('@/services/ads')],
  [
    'the ads service using the ads library',
    'src/services/ads/index.ts',
    load('react-native-google-mobile-ads'),
  ],
  [
    'the update check using the network',
    'src/services/updates/a.ts',
    "void fetch('https://a.b');\n",
  ],
];

for (const [name, file, code] of mustBlock) {
  test(`lint blocks ${name}`, async () => assert.equal(await blocked(file, code), true));
}
for (const [name, file, code] of mustAllow) {
  test(`lint allows ${name}`, async () => assert.equal(await blocked(file, code), false));
}
