import { router } from 'expo-router';
import { useState } from 'react';

import { addDays, daysBetween } from '@/domain/time/periods';
import { t } from '@/i18n/en-GB';
import { useCalendar, useLive } from '@/services/calendar/CalendarProvider';
import { files } from '@/services/files';
import { periodOn } from '@/services/hours/hours';
import {
  fitsPicture,
  readSharedRota,
  rotaCalendar,
  rotaCsv,
  rotaHtml,
  rotaText,
} from '@/services/share/rota';
import { Button } from '@/ui/Button';
import { Body, Card, LinkRow, Notice } from '@/ui/Card';
import { Choices, Field, SwitchRow } from '@/ui/Field';
import { PeriodBar } from '@/ui/PeriodBar';
import { Screen } from '@/ui/Screen';
import { DateField } from '@/ui/TimeField';
import { useSend } from '@/ui/share/useSend';
import { useNow, useToday } from '@/ui/useNow';

type Look = { names: boolean; timeOff: boolean; footer: boolean; name: string };
const USUAL: Look = { names: true, timeOff: false, footer: true, name: '' };
const ALL = '';

/** Sends a copy of the rota. What it can hold is decided in one place: `readSharedRota`. */
export default function ShareScreen() {
  const now = useNow();
  const today = useToday();
  const { store } = useCalendar();
  const jobs = useLive((s) => s.jobs());
  const weekStart = useLive((s) => s.setting('weekStart', 0));
  const [kind, setKind] = useState<'week' | 'month' | 'dates'>('month');
  const [date, setDate] = useState(today);
  const [dates, setDates] = useState({ from: today, to: addDays(today, 27) });
  const [job, setJob] = useState(ALL);
  const [look, setLook] = useState<Look>(() => ({ ...USUAL, ...store.setting('sharing', {}) }));
  const { state, send } = useSend();

  const period =
    kind === 'dates'
      ? { start: dates.from, end: dates.to }
      : periodOn(kind, date, { weekStart, job: undefined })!;
  const length = daysBetween(period.start, period.end) + 1;
  const tooLong = length > 366 || length < 1;
  const rota = useLive(
    (s) =>
      readSharedRota(s, {
        ...{ from: period.start, to: tooLong ? period.start : period.end },
        ...{ jobId: job === ALL ? null : job, names: look.names, timeOff: look.timeOff },
      }),
    [period.start, period.end, job, look.names, look.timeOff],
  );
  const change = (part: Partial<Look>) => setLook({ ...look, ...part });
  const go = (work: () => Promise<void>) => {
    // Remembered for next time. Not something to undo.
    store.quietly(() => store.saveSetting('sharing', look));
    send(work);
  };
  const name = (ending: string) => t.sharing.file(period.start, ending);
  const print = (as: 'png' | 'pdf') =>
    go(async () => {
      const { html, size } = rotaHtml(rota, { ...look, weekStart }, as);
      await files.share(name(as), as, await files.print(html, as, size));
    });
  const empty = rota.shifts.length === 0;
  const button = (
    as: keyof typeof t.sharing.kinds,
    icon: 'picture' | 'note' | 'copy' | 'month' | 'list',
    onPress: () => void,
  ) => (
    <Button
      key={as}
      icon={icon}
      kind={as === 'png' ? 'primary' : 'secondary'}
      label={t.sharing.kinds[as]}
      disabled={empty || tooLong || state === 'working'}
      onPress={onPress}
    />
  );

  return (
    <Screen>
      <Card title={t.sharing.what}>
        <Choices
          hideLabel
          label={t.sharing.what}
          value={kind}
          onChange={setKind}
          options={(['week', 'month', 'dates'] as const).map((value) => ({
            ...{ value, label: t.sharing.periods[value] },
          }))}
        />
        {kind === 'dates' ? (
          <>
            <DateField
              label={t.sharing.from}
              value={dates.from}
              onChange={(from) => setDates({ from, to: from > dates.to ? from : dates.to })}
            />
            <DateField
              label={t.sharing.to}
              value={dates.to}
              onChange={(to) => setDates({ from: to < dates.from ? to : dates.from, to })}
            />
          </>
        ) : (
          <PeriodBar
            period={period}
            label={
              kind === 'month'
                ? t.dates.month(period.start)
                : t.dates.week(period.start, period.end)
            }
            onDate={setDate}
          />
        )}
        {tooLong ? <Notice>{t.sharing.tooLong}</Notice> : null}
        {jobs.length > 1 ? (
          <Choices
            label={t.sharing.job}
            value={job}
            onChange={setJob}
            options={[
              { value: ALL, label: t.hours.allJobs },
              ...jobs.map(({ id, name: label }) => ({ value: id, label })),
            ]}
          />
        ) : null}
        <Choices
          label={t.sharing.show}
          value={look.names}
          onChange={(names) => change({ names })}
          options={[
            { value: true, label: t.sharing.names },
            { value: false, label: t.sharing.work },
          ]}
        />
        <SwitchRow
          label={t.sharing.timeOff}
          help={t.sharing.timeOffHelp}
          value={look.timeOff}
          onChange={(timeOff) => change({ timeOff })}
        />
        <Field
          label={t.sharing.name}
          value={look.name}
          maxLength={40}
          autoCapitalize="words"
          onChangeText={(text) => change({ name: text })}
        />
        <SwitchRow
          label={t.sharing.footer}
          value={look.footer}
          onChange={(footer) => change({ footer })}
        />
      </Card>

      <Card title={t.sharing.as}>
        {empty ? <Body>{t.sharing.nothing}</Body> : null}
        <Body soft>{t.sharing.never}</Body>
        {state === 'failed' ? <Notice>{t.sharing.failed}</Notice> : null}
        {state === 'working' ? <Body>{t.sharing.working}</Body> : null}
        {fitsPicture(rota) ? button('png', 'picture', () => print('png')) : null}
        {button('pdf', 'note', () => print('pdf'))}
        {button('text', 'copy', () => go(() => files.shareText(rotaText(rota, look))))}
        {button('ics', 'month', () =>
          go(() => files.share(name('ics'), 'ics', rotaCalendar(rota, look, now))),
        )}
        {button('csv', 'list', () => go(() => files.share(name('csv'), 'csv', rotaCsv(rota))))}
      </Card>
      {empty ? null : (
        <Card title={t.sharing.preview}>
          <Body>{rotaText(rota, look)}</Body>
        </Card>
      )}
      <Card title={t.sharing.live}>
        <Body>{t.sharing.liveHelp}</Body>
        <LinkRow
          icon="calendar"
          label={t.calendars.title}
          onPress={() => router.push('/calendars')}
        />
      </Card>
    </Screen>
  );
}
