const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const purchaseLibraries = require('./eslint/purchase-libraries');

const purchases = {
  group: purchaseLibraries.flatMap((name) => [name, `${name}/**`]),
  message: 'Every feature is free. Purchase libraries are not allowed (PLAN.md section 3).',
};
const adsLibrary = {
  group: ['react-native-google-mobile-ads', 'react-native-google-mobile-ads/**'],
  message: 'Only src/services/ads may use the ads library (PLAN.md section 10).',
};
const adsService = {
  group: ['@/services/ads', '@/services/ads/**', '**/services/ads', '**/services/ads/**'],
  message: 'Only the optional ad screen may use the ads service (PLAN.md section 10).',
};
const outsideDomain = {
  // An allow list: relative paths, @/domain, @/rules and temporal-polyfill. Nothing else.
  regex: '^(?!\\.{1,2}(/|$)|@/domain(/|$)|@/rules(/|$)|temporal-polyfill$)',
  message: 'src/domain is pure TypeScript: no React Native, Expo or database (PLAN.md section 5).',
};
const upwardFromDomain = {
  group: ['**/db/**', '**/services/**', '**/ui/**', '**/app/**', '**/i18n/**', '**/probes/**'],
  message: 'src/domain cannot reach into the rest of the app (PLAN.md section 5).',
};
const widgetImports = {
  // Widgets are bundled on their own. Any other import silently comes back empty there.
  regex: '^(?!\\.{1,2}/|expo-widgets$|@expo/ui/)',
  message: 'Files in src/widgets must use relative imports (docs/decisions/0004-widgets.md).',
};
const windows = {
  group: ['react-native'],
  importNames: ['Modal'],
  message: 'Use Window from src/ui/Covered.tsx, which the lock screen can hide.',
};
const restrict = (...patterns) => ({
  'no-restricted-imports': ['error', { patterns: [...patterns, windows] }],
});

// Later entries replace earlier ones for the same rule, so each lists everything it needs.
module.exports = defineConfig([
  expoConfig,
  { ignores: ['dist/**', 'android/**', 'ios/**', '.expo/**', 'node_modules/**'] },
  {
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      ...restrict(purchases, adsLibrary, adsService),
      'no-restricted-globals': [
        'error',
        ...['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource'].map((name) => ({
          name,
          message: 'Only the update check may use the network (PLAN.md section 4.1).',
        })),
      ],
    },
  },
  // The one place that may open a window.
  {
    files: ['src/ui/Covered.tsx'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [purchases, adsLibrary, adsService] }],
    },
  },
  { files: ['src/services/updates/**'], rules: { 'no-restricted-globals': 'off' } },
  { files: ['src/services/ads/**'], rules: restrict(purchases) },
  // More only asks whether there is an ad screen to show.
  {
    files: ['src/app/optional-ad.tsx', 'src/app/(tabs)/more.tsx'],
    rules: restrict(purchases, adsLibrary),
  },
  { files: ['src/widgets/**'], rules: restrict(purchases, adsLibrary, adsService, widgetImports) },
  {
    files: ['src/domain/**', 'src/rules/**'],
    ignores: ['**/*.test.ts'],
    rules: restrict(purchases, adsLibrary, adsService, outsideDomain, upwardFromDomain),
  },
]);
