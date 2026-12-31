// Checks that every outside link in src/links.ts still loads.
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/links.ts', import.meta.url), 'utf8');
const urls = [...new Set(source.match(/https:\/\/[^'"`\s]+/g) ?? [])];
if (urls.length === 0) throw new Error('No links found in src/links.ts');

async function check(url) {
  let problem = '';
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(15_000) });
      if (response.ok) return null;
      problem = `HTTP ${response.status}`;
    } catch (error) {
      problem = error.cause?.code ?? error.message;
    }
    await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
  }
  return `${problem}  ${url}`;
}

const failures = (await Promise.all(urls.map(check))).filter(Boolean);
if (failures.length > 0) {
  console.error(`Broken links:\n  ${failures.join('\n  ')}`);
  process.exit(1);
}
console.log(`All ${urls.length} links load.`);
