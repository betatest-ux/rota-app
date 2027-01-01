import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { dateOf, dayNumber } from '@/domain/calendar/grid';
import { addDays, mondayOf } from '@/domain/time/periods';
import { sumOf } from '@/domain/hours/totals';
import { t } from '@/i18n/en-GB';
import { useLive } from '@/services/calendar/CalendarProvider';
import {
  type PeriodHours,
  type PeriodKind,
  checkAverages,
  checkShifts,
  periodOn,
  readCheckSettings,
  readHours,
} from '@/services/hours/hours';
import { Button, IconButton } from '@/ui/Button';
import { Body, Card, LinkRow } from '@/ui/Card';
import { Choices } from '@/ui/Field';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { CheckList } from '@/ui/hours/Checks';
import { space } from '@/ui/theme';
import { useNow, useToday } from '@/ui/useNow';

const ALL = '';

export default function HoursScreen() {
  const now = useNow();
  const today = useToday();
  const jobs = useLive((store) => store.jobs());
  const weekStart = useLive((store) => store.setting('weekStart', 0));
  const settings = useLive(readCheckSettings);
  const [kind, setKind] = useState<PeriodKind>('week');
  const [wantedJob, setJob] = useState(ALL);
  const [date, setDate] = useState(today);

  // Pay periods belong to one job, so all of them cannot be shown together.
  const chosen = jobs.find(({ id }) => id === wantedJob);
  const job = chosen ?? (kind === 'pay' || jobs.length === 1 ? jobs[0] : undefined);
  const period = periodOn(kind, date, { weekStart, job });
  const hours = useLive(
    (store) => (period ? readHours(store, { period, jobId: job?.id ?? null, now }) : null),
    [period?.start, period?.end, job?.id, now],
  );
  const findings = useLive(
    (store) => (period ? checkShifts(store, period) : []),
    [period?.start, period?.end],
  );
  // Averages go by whole weeks. Look at the one being shown, or the last one of a longer time.
  const shown = period && today >= period.start && today <= period.end ? today : period?.end;
  const averageEnd = addDays(mondayOf(shown ?? today), 6);
  const averages = useLive((store) => checkAverages(store, averageEnd), [averageEnd]);

  const label = period
    ? kind === 'month'
      ? t.dates.month(period.start)
      : kind === 'year'
        ? period.start.slice(0, 4)
        : t.dates.week(period.start, period.end)
    : '';
  const go = (to: string) => setDate(to);

  return (
    <Screen top>
      <Text kind="title" style={styles.title}>
        {t.hours.tab}
      </Text>
      <Choices
        hideLabel
        label={t.hours.period}
        value={kind}
        onChange={(next) => {
          setKind(next);
          setDate(today);
        }}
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
            ...jobs.map(({ id, name }) => ({ value: id, label: name })),
          ]}
        />
      ) : null}

      {period && hours ? (
        <>
          <View style={styles.bar}>
            <IconButton
              icon="left"
              label={t.hours.previous}
              onPress={() => go(dateOf(dayNumber(period.start) - 1))}
            />
            <Text kind="heading" style={styles.period} accessibilityLiveRegion="polite">
              {label}
            </Text>
            <IconButton
              icon="right"
              label={t.hours.next}
              onPress={() => go(dateOf(dayNumber(period.end) + 1))}
            />
          </View>
          <Totals hours={hours} />
        </>
      ) : (
        <Card>
          <Body>{t.hours.noPayPeriod}</Body>
          <Button
            label={t.hours.setPayPeriod}
            onPress={() => job && router.push({ pathname: '/job/[id]', params: { id: job.id } })}
          />
        </Card>
      )}

      <Card title={t.hours.checks}>
        {findings.length + (averages?.findings.length ?? 0) === 0 ? (
          <Body>{t.hours.noChecks}</Body>
        ) : (
          <CheckList findings={[...(averages?.findings ?? []), ...findings]} />
        )}
        <Text kind="small" soft>
          {t.hours.checksHelp}
        </Text>
        <LinkRow icon="settings" label={t.hours.settings} onPress={() => router.push('/checks')} />
      </Card>

      {averages && averages.week.averageMinutes > 0 ? (
        <Card title={t.hours.average}>
          <Text kind="time">{t.hours.aWeek(averages.week.averageMinutes)}</Text>
          <Body soft>{t.hours.averageFor(averages.week.weeks, averageEnd)}</Body>
          {averages.covered ? null : <Body>{t.hours.averagePart(averages.week.periodStart)}</Body>}
          {averages.week.excludedDays > 0 ? (
            <Body soft>
              {t.hours.averageLeave}
              {averages.week.complete ? '' : ` ${t.hours.averageIncomplete}`}
            </Body>
          ) : null}
          {settings.optedOut ? <Body>{t.hours.optedOut}</Body> : null}
        </Card>
      ) : null}
      {hours ? <ThreeCounts hours={hours} /> : null}
    </Screen>
  );
}

function Totals({ hours }: { hours: PeriodHours }) {
  const { done, toCome, leave, sick, contractedMinutes, changed } = hours;
  const work = sumOf(done, toCome);
  const all = sumOf(work, leave, sick).paidMinutes;
  if (hours.shifts === 0 && leave.workingMinutes + sick.workingMinutes === 0) {
    return (
      <Card>
        <Body>{t.hours.nothing}</Body>
      </Card>
    );
  }
  const split = toCome.workingMinutes > 0 && done.workingMinutes > 0;
  return (
    <Card title={t.hours.paid}>
      <Text kind="time">{t.dates.length(work.paidMinutes)}</Text>
      <Body soft>{t.hours.summary(hours.shifts, hours.sleepIns)}</Body>
      {split ? <Line label={t.hours.worked} minutes={done.paidMinutes} /> : null}
      {split ? <Line label={t.hours.toCome} minutes={toCome.paidMinutes} /> : null}
      {leave.paidMinutes > 0 ? <Line label={t.hours.leave} minutes={leave.paidMinutes} /> : null}
      {sick.paidMinutes > 0 ? <Line label={t.hours.sick} minutes={sick.paidMinutes} /> : null}
      {contractedMinutes === null ? null : (
        <>
          <Line label={t.hours.contracted} minutes={contractedMinutes} />
          <Body>{t.hours.against(all - contractedMinutes)}</Body>
          {leave.paidMinutes + sick.paidMinutes > 0 ? (
            <Text kind="small" soft>
              {t.hours.againstHelp}
            </Text>
          ) : null}
        </>
      )}
      {changed.shifts > 0 ? <Body>{t.hours.changed(changed)}</Body> : null}
      {done.workingMinutes > 0 ? (
        <Text kind="small" soft>
          {t.hours.assumed}
        </Text>
      ) : null}
    </Card>
  );
}

/** The three counts side by side. There is no need when they are the same. */
function ThreeCounts({ hours }: { hours: PeriodHours }) {
  const [explained, setExplained] = useState(false);
  const { workingMinutes, minimumWageMinutes, paidMinutes } = sumOf(hours.done, hours.toCome);
  if (workingMinutes === minimumWageMinutes && workingMinutes === paidMinutes) return null;
  const count = (label: string, minutes: number, help: string) => (
    <View key={label}>
      <Line label={label} minutes={minutes} />
      {explained ? (
        <Text kind="small" soft>
          {help}
        </Text>
      ) : null}
    </View>
  );
  return (
    <Card title={t.hours.threeCounts}>
      {count(t.hours.working, workingMinutes, t.hours.workingHelp)}
      {count(t.hours.minimumWage, minimumWageMinutes, t.hours.minimumWageHelp)}
      {count(t.hours.paid, paidMinutes, t.hours.paidHelp)}
      {explained ? null : (
        <Button
          kind="quiet"
          icon="info"
          label={t.hours.explain}
          onPress={() => setExplained(true)}
        />
      )}
    </Card>
  );
}

function Line({ label, minutes }: { label: string; minutes: number }) {
  return (
    <View accessible style={styles.line}>
      <Text style={styles.lineLabel}>{label}</Text>
      <Text kind="strong" style={styles.amount}>
        {t.dates.length(minutes)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  title: { paddingHorizontal: 4 },
  bar: { flexDirection: 'row', alignItems: 'center' },
  period: { flex: 1, textAlign: 'center' },
  line: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s },
  lineLabel: { flexGrow: 1 },
  amount: { marginLeft: 'auto' },
});
