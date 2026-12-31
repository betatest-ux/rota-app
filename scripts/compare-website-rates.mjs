// Compares src/rules with the rates the SocialCareKit website uses. Needs a connection.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const source =
  process.argv[2] ??
  'https://raw.githubusercontent.com/betatest-ux/socialcarekit/main/site/src/data/rates.json';
const site = source.startsWith('https:')
  ? await fetch(source).then((response) => {
      if (!response.ok)
        throw new Error(`The website's rates could not be read: ${response.status}`);
      return response.json();
    })
  : JSON.parse(readFileSync(source, 'utf8'));
const load = (name) =>
  JSON.parse(readFileSync(join(import.meta.dirname, '../src/rules/data', `${name}.json`), 'utf8'));

const differences = [];
let compared = 0;
const compare = (name, app, website) => {
  compared += 1;
  if (app !== website) differences.push(`${name}: app ${app}, website ${website}`);
};

const bands = {
  nlw_21_over: 'adult',
  age_18_20: 'age18to20',
  age_16_17: 'under18',
  apprentice: 'apprentice',
};
const wages = load('minimum-wage');
for (const { band, hourly_rate, effective_from } of site.nmw) {
  const own = wages.find((set) => set.effectiveFrom === effective_from);
  if (!bands[band]) differences.push(`The website has a band the app does not know: ${band}`);
  else if (own)
    compare(`${band} from ${effective_from}`, own.rates[bands[band]] / 10_000, hourly_rate);
  else if (effective_from > wages[0].effectiveFrom) {
    differences.push(`The website has rates from ${effective_from}; the app does not`);
  }
}
const newest = wages.at(-1).effectiveFrom;
if (!site.nmw.some((rate) => rate.effective_from === newest)) {
  differences.push(`The app has rates from ${newest}; the website does not`);
}
for (const { adult, nations } of load('working-time')) {
  const pairs = {
    weekly_limit: adult.weeklyMinutes / 60,
    daily_rest: adult.dailyRestMinutes / 60,
    weekly_rest: adult.weeklyRestMinutes / 60,
    break_minutes: adult.breakMinutes,
    break_trigger_hours: adult.breakAfterMinutes / 60,
    night_limit: adult.nightAverageMinutes / 60,
  };
  for (const [key, value] of Object.entries(pairs))
    compare(`${key}, ${nations.join('/')}`, value, site.wtr[key]);
}

if (compared < 20)
  differences.push(`Only ${compared} values were compared. Has the website's file changed shape?`);
if (differences.length > 0) {
  console.error(differences.join('\n'));
  process.exit(1);
}
console.log(`The app and the website agree on all ${compared} rates and limits.`);
