// Builds the widgets the way the native build does, so a broken widget fails here and not
// ten minutes into an app build. Needs android/ and ios/: run "npx expo prebuild --no-install" first.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const expected = JSON.parse(readFileSync('app.json', 'utf8'))
  .expo.plugins.find((plugin) => plugin[0] === 'expo-widgets')[1]
  .widgets.map(({ name }) => name);
const folder = mkdtempSync(join(tmpdir(), 'widgets-'));

for (const platform of ['android', 'ios']) {
  const output = join(folder, `${platform}.json`);
  execFileSync(
    process.execPath,
    ['node_modules/expo-widgets/scripts/build-layout-registry.mjs', '.', platform, output],
    { stdio: ['ignore', 'ignore', 'inherit'] },
  );
  const { widgets } = JSON.parse(readFileSync(output, 'utf8'));
  const missing = expected.filter((name) => !widgets[name]);
  if (missing.length > 0) {
    console.error(`${platform}: no layout for ${missing.join(', ')}`);
    process.exit(1);
  }
  console.log(`${platform}: ${expected.length} widget layout built.`);
}
