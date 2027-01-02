import { readFileSync } from 'node:fs';

const listing = readFileSync('docs/store/listing.md', 'utf8');
const text = (heading: string) => {
  const found = new RegExp(`## ${heading}[^\\n]*\\n+\`\`\`\\n([\\s\\S]*?)\\n\`\`\``).exec(listing);
  if (!found) throw new Error(`No ${heading}`);
  return found[1]!;
};

// The limits of both stores.
test.each([
  ['Title', 30],
  ['Subtitle', 30],
  ['Short description', 80],
  ['Keywords', 100],
  ['Promotional text', 170],
  ['Description', 4000],
])('%s fits', (heading, most) => expect([...text(heading)].length).toBeLessThanOrEqual(most));

test('says what it is, and nothing the stores or Google Ads forbid', () => {
  const description = text('Description');
  expect(description.split('\n\n')[0]).toContain('part of SocialCareKit');
  const ads = description.match(/[^.]*\bads?\b[^.]*/gi);
  expect(ads).toEqual([' No ads unless you choose to watch one']);
  const all = ['Title', 'Short description', 'Promotional text', 'Description'].map(text).join();
  expect(all).not.toMatch(/support us|roster|illegal|\bbest\b|#1|premium/i);
});
