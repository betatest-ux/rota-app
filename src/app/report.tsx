import { router } from 'expo-router';
import { useState } from 'react';

import { t } from '@/i18n/en-GB';
import { useCalendar, useLive } from '@/services/calendar/CalendarProvider';
import { files } from '@/services/files';
import { type PeriodKind, periodOn } from '@/services/hours/hours';
import { type ReportChoice, readReport, reportCsv, reportHtml } from '@/services/share/report';
import { Button } from '@/ui/Button';
import { Body, Card, Notice } from '@/ui/Card';
import { Choices, Field } from '@/ui/Field';
import { PeriodBar } from '@/ui/PeriodBar';
import { Screen } from '@/ui/Screen';
import { useSend } from '@/ui/share/useSend';
import { useNow, useToday } from '@/ui/useNow';

const ALL = '';

/** A record of hours, and of pay if it is asked for. */
export default function ReportScreen() {
  const now = useNow();
  const today = useToday();
  const { store } = useCalendar();
  const jobs = useLive((s) => s.jobs());
  const weekStart = useLive((s) => s.setting('weekStart', 0));
  const [kind, setKind] = useState<PeriodKind>('month');
  const [wantedJob, setJob] = useState(ALL);
  const [date, setDate] = useState(today);
  // Never remembered, so that pay is only in a report when it was asked for that time.
  const [withPay, setWithPay] = useState(false);
  const [name, setName] = useState(() => store.setting('sharing', { name: '' }).name ?? '');
  const { state, send } = useSend();

  const chosen = jobs.find(({ id }) => id === wantedJob);
  const job = chosen ?? (kind === 'pay' || jobs.length === 1 ? jobs[0] : undefined);
  const period = periodOn(kind, date, { weekStart, job });
  const choice: ReportChoice | null = period && {
    ...{ period, jobId: job?.id ?? null, withPay, now, name },
  };
  const count = useLive(
    (s) =>
      period
        ? s
            .shiftsBetween(period.start, period.end)
            .filter((shift) => !job || shift.jobId === job.id).length
        : 0,
    [period?.start, period?.end, job?.id],
  );
  const make = (as: 'pdf' | 'csv') =>
    choice &&
    send(async () => {
      const report = readReport(store, choice);
      const file = t.reports.file(withPay ? 'pay' : 'hours', choice.period.start, as);
      if (as === 'csv') return files.share(file, as, reportCsv(report));
      const { html, size } = reportHtml(report, choice);
      await files.share(file, as, await files.print(html, as, size));
    });
  const label = period
    ? kind === 'month'
      ? t.dates.month(period.start)
      : kind === 'year'
        ? period.start.slice(0, 4)
        : t.dates.week(period.start, period.end)
    : '';

  return (
    <Screen>
      <Body soft>{t.reports.help}</Body>
      <Card>
        <Choices
          label={t.reports.about}
          value={withPay}
          onChange={setWithPay}
          options={[
            { value: false, label: t.reports.hours },
            { value: true, label: t.reports.pay },
          ]}
        />
        <Choices
          label={t.hours.period}
          value={kind}
          onChange={setKind}
          options={(['week', 'pay', 'month', 'year'] as const).map((value) => ({
            ...{ value, label: t.hours.periods[value] },
          }))}
        />
        {jobs.length > 1 ? (
          <Choices
            label={t.hours.job}
            value={job?.id ?? ALL}
            onChange={setJob}
            options={[
              ...(kind === 'pay' ? [] : [{ value: ALL, label: t.hours.allJobs }]),
              ...jobs.map(({ id, name: own }) => ({ value: id, label: own })),
            ]}
          />
        ) : null}
        {period ? (
          <PeriodBar period={period} label={label} onDate={setDate} />
        ) : (
          <>
            <Body>{t.hours.noPayPeriod}</Body>
            <Button
              kind="secondary"
              label={t.hours.setPayPeriod}
              onPress={() => job && router.push({ pathname: '/job/[id]', params: { id: job.id } })}
            />
          </>
        )}
        <Field
          label={t.sharing.name}
          value={name}
          maxLength={40}
          autoCapitalize="words"
          onChangeText={setName}
        />
      </Card>
      <Card title={t.sharing.as}>
        {withPay ? <Notice>{t.reports.payWarning}</Notice> : null}
        {withPay ? <Body soft>{t.reports.payHelp}</Body> : null}
        {period && count === 0 ? <Body>{t.sharing.nothing}</Body> : null}
        {state === 'failed' ? <Notice>{t.sharing.failed}</Notice> : null}
        {state === 'working' ? <Body>{t.sharing.working}</Body> : null}
        {(['pdf', 'csv'] as const).map((as) => (
          <Button
            key={as}
            icon={as === 'pdf' ? 'note' : 'list'}
            kind={as === 'pdf' ? 'primary' : 'secondary'}
            label={t.reports.kinds[as]}
            disabled={count === 0 || state === 'working'}
            onPress={() => make(as)}
          />
        ))}
      </Card>
    </Screen>
  );
}
