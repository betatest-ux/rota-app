import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Row } from '@/db/store';
import { dateOf, dayNumber } from '@/domain/calendar/grid';
import type { Period } from '@/domain/time/periods';
import { t } from '@/i18n/en-GB';
import { links, official } from '@/links';
import { useLive } from '@/services/calendar/CalendarProvider';
import { periodOn } from '@/services/hours/hours';
import { type PayEstimate, payPeriodOn, paydayOf, payslipsIn, readPay } from '@/services/pay/pay';
import { Button, IconButton } from '@/ui/Button';
import { Body, Card, LinkRow } from '@/ui/Card';
import { Choices } from '@/ui/Field';
import { Screen } from '@/ui/Screen';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { space } from '@/ui/theme';
import { useNow, useToday } from '@/ui/useNow';

type Job = Row<'job'>;
const setUp = (id: string) => router.push({ pathname: '/my-pay/[id]', params: { id } });
const openSlip = (id: string, { start, end }: Period) =>
  router.push({ pathname: '/payslip/[id]', params: { id, start, end } });

export default function PayScreen() {
  const now = useNow();
  const today = useToday();
  const jobs = useLive((store) => store.jobs());
  const [wantedJob, setJob] = useState('');
  const [date, setDate] = useState(today);
  const job = jobs.find(({ id }) => id === wantedJob) ?? jobs[0];
  const own = job ? payPeriodOn(job, date) : null;
  const period = own ?? periodOn('month', date, { weekStart: 0, job })!;
  const started = useLive((store) => !!job && store.payRules(job.id).length > 0, [job?.id]);
  const estimate = useLive(
    (store) => (job ? readPay(store, { job, period, now }) : null),
    [job?.id, period.start, period.end, now],
  );
  const payslips = useLive(
    (store) => (job ? payslipsIn(store, job.id, period) : []),
    [job?.id, period.start, period.end],
  );
  const payday = job && own ? paydayOf(job, own) : null;

  return (
    <Screen top>
      <Text kind="title" style={styles.title}>
        {t.pay.tab}
      </Text>
      {jobs.length > 1 ? (
        <Choices
          label={t.pay.job}
          value={job?.id ?? null}
          onChange={setJob}
          options={jobs.map(({ id, name }) => ({ value: id, label: name }))}
        />
      ) : null}
      {job && !started ? (
        <Card title={t.pay.start}>
          <Body>{t.pay.startHelp}</Body>
          <Button label={t.pay.setUp} onPress={() => setUp(job.id)} />
        </Card>
      ) : null}
      {job && started ? (
        <>
          <View style={styles.bar}>
            <IconButton
              icon="left"
              label={t.hours.previous}
              onPress={() => setDate(dateOf(dayNumber(period.start) - 1))}
            />
            <Text kind="heading" style={styles.period} accessibilityLiveRegion="polite">
              {t.dates.week(period.start, period.end)}
            </Text>
            <IconButton
              icon="right"
              label={t.hours.next}
              onPress={() => setDate(dateOf(dayNumber(period.end) + 1))}
            />
          </View>
          {own ? null : (
            <LinkRow icon="info" label={t.pay.calendarMonth} onPress={() => setUp(job.id)} />
          )}
          {estimate && 'missingRateOn' in estimate ? (
            <Card title={t.pay.estimate}>
              <Body>{t.pay.needsRate(estimate.missingRateOn)}</Body>
              <Button label={t.pay.addRate} onPress={() => setUp(job.id)} />
            </Card>
          ) : null}
          {estimate && 'pay' in estimate ? (
            <Estimate job={job} estimate={estimate} payday={payday} />
          ) : null}
          <Card title={t.pay.payslip}>
            {payslips.map(({ payslip, period: paid }) => (
              <LinkRow
                key={payslip.id}
                icon="note"
                label={t.pay.savedSlip(payslip.gross)}
                detail={t.dates.week(paid.start, paid.end)}
                onPress={() => openSlip(job.id, paid)}
              />
            ))}
            {payslips.length === 0 ? (
              <>
                <Body>{t.pay.payslipHelp}</Body>
                <Button
                  kind="secondary"
                  label={t.pay.payslipAdd}
                  onPress={() => openSlip(job.id, period)}
                />
              </>
            ) : null}
            <LinkRow
              outside
              icon="care"
              label={t.pay.slipGuide}
              onPress={() => void Linking.openURL(links.payslipGuide)}
            />
          </Card>
          <Card>
            <LinkRow icon="settings" label={t.pay.myPay} onPress={() => setUp(job.id)} />
          </Card>
        </>
      ) : null}
    </Screen>
  );
}

function Estimate(props: { job: Job; estimate: PayEstimate; payday: string | null }) {
  const { job, estimate, payday } = props;
  const { pay, earned, leave, sickMinutes, total } = estimate;
  const rules = useLive((store) => store.payRules(job.id), [job.id]);
  const nameOf = (id: string) => {
    const rule = rules.find((each) => each.id === id);
    return rule ? t.pay.describe(rule) : null;
  };
  if (total === 0 && sickMinutes === 0)
    return (
      <Card title={t.pay.estimate}>
        <Body>{t.pay.nothing}</Body>
      </Card>
    );
  return (
    <>
      <Card title={t.pay.estimate}>
        <Text kind="time">{t.pay.money(total)}</Text>
        {payday ? <Body>{t.pay.payday(payday)}</Body> : null}
        {earned < total && earned > 0 ? <Line label={t.pay.earned} amount={earned} /> : null}
        <Text kind="small" soft>
          {t.pay.estimateHelp}
        </Text>
      </Card>
      <Card title={t.pay.lines}>
        {pay.lines.map((line) => (
          <Line
            key={`${line.kind} ${line.id} ${line.rate}`}
            label={line.kind === 'basic' ? t.pay.lineNames.basic : t.pay.lineNames[line.kind]}
            detail={[line.kind === 'basic' ? null : nameOf(line.id), t.pay.line(line)]
              .filter((part) => part !== null)
              .join('\n')}
            amount={line.amount}
          />
        ))}
        {leave.minutes > 0 ? (
          <Line label={t.pay.leave} detail={t.dates.length(leave.minutes)} amount={leave.amount} />
        ) : null}
        {leave.minutes > 0 ? (
          <Text kind="small" soft>
            {t.pay.leaveHelp}
          </Text>
        ) : null}
        {sickMinutes > 0 ? <Body soft>{t.pay.sick(sickMinutes)}</Body> : null}
      </Card>
      <MinimumWage job={job} estimate={estimate} />
    </>
  );
}

function MinimumWage({ job, estimate }: { job: Job; estimate: PayEstimate }) {
  const [open, setOpen] = useState(false);
  const { minimumWage: check, pay, band } = estimate;
  const words = t.pay.wage;
  if (!check.checked && check.reason === 'no_hours') return null;
  const short = check.checked && check.shortfall > 0;
  const found = check.checked
    ? short
      ? words.short(check.averageRate, check.requiredRate, check.shortfall)
      : words.fine(check.averageRate, check.requiredRate)
    : words.unknown;
  const place = job.nation === 'northern_ireland' ? 'northernIreland' : 'greatBritain';
  const link = (label: string, icon: 'info' | 'care' | 'phone', url: string) => (
    <LinkRow outside label={label} icon={icon} onPress={() => void Linking.openURL(url)} />
  );
  return (
    <Card title={words.name}>
      <LinkRow
        icon={short ? 'warning' : 'info'}
        label={short ? t.hours.checks : words.how}
        detail={found}
        onPress={() => setOpen(true)}
      />
      {open ? (
        <Sheet title={words.name} onClose={() => setOpen(false)}>
          <Body>{found}</Body>
          {check.checked ? (
            <Card title={t.hours.why}>
              {words.rule(t.pay.bands[band], check.requiredRate).map((text) => (
                <Body key={text}>{text}</Body>
              ))}
              {pay.leftOutOfMinimumWage > 0 ? (
                <Body>{words.left(pay.leftOutOfMinimumWage)}</Body>
              ) : null}
            </Card>
          ) : null}
          <Card title={t.hours.whatNow}>
            <Body>{words.next}</Body>
            {link(t.hours.govUk, 'info', official[place].minimumWage)}
            {link(t.hours.guide, 'care', links.sleepInPay)}
            {link(t.hours.advice[place], 'phone', official[place].advice)}
            <Text kind="small" soft>
              {t.more.advice}
            </Text>
          </Card>
        </Sheet>
      ) : null}
    </Card>
  );
}

function Line({ label, detail, amount }: { label: string; detail?: string; amount: number }) {
  return (
    <View accessible style={styles.line}>
      <View style={styles.grow}>
        <Text>{label}</Text>
        {detail ? (
          <Text kind="small" soft>
            {detail}
          </Text>
        ) : null}
      </View>
      <Text kind="strong">{t.pay.money(amount)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  title: { paddingHorizontal: 4 },
  bar: { flexDirection: 'row', alignItems: 'center' },
  period: { flex: 1, textAlign: 'center' },
  line: { flexDirection: 'row', gap: space.m },
  grow: { flex: 1 },
});
