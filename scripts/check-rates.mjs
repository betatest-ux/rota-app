// UK rates and limits may appear only in src/rules, where each has a date and a source.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..', 'src');
const load = (name) => JSON.parse(readFileSync(join(root, 'rules/data', `${name}.json`), 'utf8'));

const banned = new Set();
for (const { rates } of load('minimum-wage')) {
  for (const rate of Object.values(rates)) {
    banned.add(rate);
    // £10.00 and £8.00 look like ordinary numbers, so only their exact form above is checked.
    if (rate % 10_000 !== 0) banned.add(rate / 10_000);
  }
}
for (const { adult, young } of load('working-time')) {
  // These are 7 and 3. They are only ever shown as words, and would match every week in the code.
  const { optOutNoticeDays: _days, optOutNoticeMostMonths: _months, ...limits } = adult;
  for (const limit of [...Object.values(limits), ...Object.values(young)]) {
    if (typeof limit === 'number') banned.add(limit);
  }
}
for (const { irregularAccrualBasisPoints: rate } of load('holiday')) {
  if (rate) banned.add(rate).add(rate / 100);
}
banned.delete(1440); // Also the minutes in a day.

// Comments do not count, and neither do the clock times a shift starts and ends at.
const ignored = /\/\*[\s\S]*?\*\/|\/\/.*|'\d\d:\d\d'/g;
const numbersIn = (text) =>
  (text.replace(ignored, '').match(/(?<![\w.])\d[\d_]*(\.\d+)?/g) ?? []).map((number) =>
    Number(number.replaceAll('_', '')),
  );
if (!numbersIn('x = 127_100; // 99').some((number) => banned.has(number))) {
  throw new Error('This check no longer works: it missed a known rate.');
}

/**
 * Files that read a rota are full of small whole numbers: pixels, days and spreadsheet codes. There
 * only figures that could not be one of those are looked for, which still covers every pay rate.
 */
const isBanned = (file, number) =>
  banned.has(number) && (!/^import[\\/]/.test(file) || number >= 1000 || !Number.isInteger(number));
if (!isBanned('import/a.ts', 127_100) || !isBanned('pay/a.ts', 720)) {
  throw new Error('This check no longer works: it would miss a rate.');
}

const files = readdirSync(join(root, 'domain'), { recursive: true }).filter(
  (file) => file.endsWith('.ts') && !/\.(test|fixtures)\.ts$/.test(file),
);
if (files.length < 10) throw new Error('This check no longer works: it found too few files.');
const found = files.flatMap((file) =>
  numbersIn(readFileSync(join(root, 'domain', file), 'utf8'))
    .filter((number) => isBanned(file, number))
    .map((number) => `src/domain/${file} contains ${number}`),
);
if (found.length > 0) {
  console.error(`Move these to src/rules:\n${found.join('\n')}`);
  process.exit(1);
}
console.log(`No UK rates or limits in ${files.length} engine files.`);
