// Puts the words from docs/store/listing.md above each picture, and makes Google's banner.
// The phone runs on GitHub take the plain pictures (the "store" parts). Put them in one folder, as
// iphone/, ipad/ and android/, then run: node scripts/store-pictures.mjs that-folder
// It needs Playwright, which is not one of the app's packages.
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const from = process.argv[2];
if (!from) throw new Error('Say which folder the plain pictures are in');
const root = new URL('..', import.meta.url).pathname;
const to = join(root, 'docs/store/pictures');

const listing = readFileSync(join(root, 'docs/store/listing.md'), 'utf8');
const words = [
  ...listing.split('## Screenshots')[1].matchAll(/^\| (?!Screen |-)[^|]+\| ([^|]+) \|$/gm),
];
if (words.length !== 6) throw new Error(`Expected words for 6 pictures, found ${words.length}`);

const data = (path, type) => `data:${type};base64,${readFileSync(path).toString('base64')}`;
const font = (weight) => data(join(root, `assets/fonts/PlusJakartaSans-${weight}.ttf`), 'font/ttf');
const style = `
  @font-face { font-family: Jakarta; src: url(${font('ExtraBold')}); font-weight: 800; }
  @font-face { font-family: Jakarta; src: url(${font('Bold')}); font-weight: 700; }
  * { box-sizing: border-box; margin: 0; }
  body { background: #0f5257; color: #fff; font-family: Jakarta; overflow: hidden; height: 100vh; }`;

const browser = await chromium.launch();
async function save(html, width, height, file) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  await page.setContent(`<style>${style}</style>${html}`);
  await page.evaluate(() => document.fonts.ready);
  const fits = await page.evaluate(() => document.querySelector('h1').scrollWidth <= innerWidth);
  if (!fits) throw new Error(`The words do not fit: ${file}`);
  await page.screenshot({ path: join(to, file) });
  await page.close();
}

mkdirSync(to, { recursive: true });
// The sizes the stores want are in docs/store/listing.md.
const sizes = { iphone: [1320, 2868], ipad: [2064, 2752], android: [1080, 2400] };
for (const [device, [width, height]] of Object.entries(sizes)) {
  const names = readdirSync(join(from, device)).filter((name) => name.endsWith('.png'));
  if (names.length !== 6)
    throw new Error(`Expected 6 pictures in ${device}, found ${names.length}`);
  for (const [i, name] of names.sort().entries()) {
    const plain = readFileSync(join(from, device, name));
    const size = [plain.readUInt32BE(16), plain.readUInt32BE(20)];
    if (String(size) !== String([width, height])) throw new Error(`${device}/${name} is ${size}`);
    const caption = words[i][1];
    const unit = width / 100;
    const shown = device === 'ipad' ? 84 : 86;
    await save(
      `<h1 style="font-weight:800;font-size:${unit * (device === 'ipad' ? 5.6 : 8)}px;line-height:1.15;
        text-align:center;text-wrap:balance;padding:0 ${unit * 7}px;height:${unit * (device === 'ipad' ? 17 : 29)}px;
        display:flex;align-items:center;justify-content:center">${caption}</h1>
      <img src="${data(join(from, device, name), 'image/png')}" style="display:block;width:${shown}%;
        margin:0 auto;border-radius:${unit * 5}px;border:${unit * 0.8}px solid #0b4145">`,
      ...[width, height, `${device}-${i + 1}.png`],
    );
  }
}
await save(
  `<div style="display:flex;align-items:center;gap:44px;height:100%;padding:0 72px">
    <img src="${data(join(root, 'assets/icon.png'), 'image/png')}"
      style="width:220px;border-radius:48px;border:3px solid #dcecec">
    <div><h1 style="font-weight:800;font-size:64px;line-height:1.1">My Shift Work Calendar</h1>
      <p style="font-weight:700;font-size:34px;margin-top:16px;color:#f4a259">Rota planner</p>
      <p style="font-weight:700;font-size:26px;margin-top:20px">Free. Part of SocialCareKit.</p></div>
  </div>`,
  ...[1024, 500, 'google-banner.png'],
);
await browser.close();
