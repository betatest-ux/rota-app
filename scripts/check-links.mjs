// Checks that every outside link in src/links.ts still loads.
// "Too many requests" says nothing about the page, so after longer waits it is listed but is not a failure.
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/links.ts', import.meta.url), 'utf8');
const urls = [...new Set(source.match(/https:\/\/[^'"`\s]+/g) ?? [])];
if (urls.length === 0) throw new Error('No links found in src/links.ts');

async function check(url) {
  let problem = '';
  let busy = false;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(15_000) });
      if (response.ok) return null;
      busy = response.status === 429;
      problem = `HTTP ${response.status}`;
    } catch (error) {
      busy = false;
      problem = error.cause?.code ?? error.message;
    }
    await new Promise((resolve) => setTimeout(resolve, attempt * (busy ? 10_000 : 1000)));
  }
  return { busy, line: `${problem}  ${url}` };
}

const results = (await Promise.all(urls.map(check))).filter(Boolean);
const lines = (busy) => results.filter((each) => each.busy === busy).map(({ line }) => line);
const unchecked = lines(true);
const failures = lines(false);
if (unchecked.length > 0) console.warn(`Not checked, site busy:\n  ${unchecked.join('\n  ')}`);
if (failures.length > 0) {
  console.error(`Broken links:\n  ${failures.join('\n  ')}`);
  process.exit(1);
}
console.log(`${urls.length - unchecked.length} of ${urls.length} links load.`);
