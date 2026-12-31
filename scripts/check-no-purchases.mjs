// Fails if a purchase library is installed, directly or through another package.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const banned = new Set(createRequire(import.meta.url)('../eslint/purchase-libraries.js'));
const lockPath = process.argv[2] ?? new URL('../package-lock.json', import.meta.url);
const { packages } = JSON.parse(readFileSync(lockPath, 'utf8'));
const found = Object.keys(packages).filter((path) =>
  banned.has(path.slice(path.lastIndexOf('node_modules/') + 'node_modules/'.length)),
);

if (found.length > 0) {
  console.error(`Purchase libraries are not allowed (PLAN.md section 3):\n  ${found.join('\n  ')}`);
  process.exit(1);
}
console.log(`No purchase libraries among ${Object.keys(packages).length} packages.`);
