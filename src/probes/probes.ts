// Phase 0 experiments (PLAN.md section 12). Delete this folder and the phone checks screen once
// the results in docs/decisions have been confirmed on real phones.
import { londonMinutes } from '@/domain/time/london';
import { timeCases } from '@/domain/time/london.fixtures';
import { workedExamples, wrongExamples } from '@/domain/worked-examples.fixtures';
import { t } from '@/i18n/en-GB';
import { checkBackups } from '@/probes/backup-check';
import { openRota } from '@/services/calendar/phone';

function store() {
  const database = openRota();
  database.execSync(
    'CREATE TABLE IF NOT EXISTS probe (key TEXT PRIMARY KEY, value TEXT NOT NULL);',
  );
  return {
    get: (key: string) =>
      database.getFirstSync<{ value: string }>('SELECT value FROM probe WHERE key = ?', key)?.value,
    set: (key: string, value: string) =>
      database.runSync('INSERT OR REPLACE INTO probe (key, value) VALUES (?, ?)', key, value),
  };
}

async function time() {
  const wrong = timeCases.filter((c) => londonMinutes(c.date, c.start, c.end) !== c.minutes);
  return wrong.length === 0
    ? t.checks.timePass(timeCases.length)
    : t.checks.timeFail(wrong.map((c) => c.name).join(', '));
}

async function rules() {
  const wrong = wrongExamples();
  return wrong.length === 0
    ? t.checks.rulesPass(workedExamples.length)
    : t.checks.timeFail(wrong.join(', '));
}

async function databaseSurvives() {
  const probe = store();
  const first = probe.get('first') ?? new Date().toISOString();
  probe.set('first', first);
  return t.checks.databaseFirst(first);
}

async function backup() {
  const { problem, seconds } = await checkBackups();
  return problem === null ? t.checks.backupPass(seconds) : t.checks.timeFail(problem);
}

export const probes = [
  { id: 'time', title: t.checks.time, run: time },
  { id: 'rules', title: t.checks.rules, run: rules },
  { id: 'database', title: t.checks.database, run: databaseSurvives },
  { id: 'backup', title: t.checks.backup, hint: t.checks.backupHint, run: backup },
];
