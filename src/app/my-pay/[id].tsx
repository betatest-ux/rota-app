import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import type { PayOptions } from '@/db/schema';
import type { HourlyPay } from '@/domain/hours/count';
import type { WageBand } from '@/domain/pay/minimum-wage';
import { periodContaining } from '@/domain/time/periods';
import { t } from '@/i18n/en-GB';
import { minimumWageOn } from '@/rules';
import { useCalendar, useLive } from '@/services/calendar/CalendarProvider';
import { type PayRule, paydayOf, readBand } from '@/services/pay/pay';
import { Button } from '@/ui/Button';
import { Body, Card, LinkRow } from '@/ui/Card';
import { Choices, SwitchRow } from '@/ui/Field';
import { Screen } from '@/ui/Screen';
import { DateField } from '@/ui/TimeField';
import { PayPeriodFields, isPeriod } from '@/ui/hours/PayPeriodFields';
import { useToday } from '@/ui/useNow';

const bands = ['adult', 'age18to20', 'under18', 'apprentice'] as const satisfies WageBand[];

export default function MyPayScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { store } = useCalendar();
  const today = useToday();
  const job = useLive((each) => each.get('job', id), [id]);
  const rules = useLive((each) => each.payRules(id), [id]);
  const band = useLive(readBand);
  // While the day of the month is being typed it may not be one yet, so it waits here.
  const [period, setPeriod] = useState(job?.payOptions.period);
  if (!job) {
    return (
      <Screen>
        <Body>{t.edit.gone}</Body>
      </Screen>
    );
  }
  const { payOptions: options } = job;
  const save = (part: Partial<PayOptions>) =>
    store.change('pay', () => store.save('job', { ...job, payOptions: { ...options, ...part } }));
  const openRule = (kind: 'base' | 'extra', rule?: PayRule) =>
    router.push({ pathname: '/pay-rule/[id]', params: { id: rule?.id ?? 'new', job: id, kind } });
  const rows = (base: boolean) =>
    rules
      .filter(({ kind }) => (kind === 'base') === base)
      .map((rule) => (
        <LinkRow
          key={rule.id}
          icon="money"
          label={t.pay.describe(rule)}
          detail={[
            t.pay.from(rule.effectiveFrom),
            ...(rule.effectiveTo ? [t.pay.until(rule.effectiveTo)] : []),
          ].join(' ')}
          onPress={() => openRule(base ? 'base' : 'extra', rule)}
        />
      ));
  const now = options.period ? periodContaining(options.period, today) : null;
  const payday = now ? paydayOf(job, now) : null;
  const wage = minimumWageOn(job.nation, today);

  return (
    <Screen>
      <Card title={t.pay.rate}>
        {rows(true)}
        <Body soft>{t.pay.rateHelp}</Body>
        <Button
          kind="secondary"
          icon="add"
          label={t.pay.addRate}
          onPress={() => openRule('base')}
        />
      </Card>
      <Card title={t.pay.extras}>
        {rows(false)}
        {rules.every(({ kind }) => kind === 'base') ? <Body>{t.pay.noExtras}</Body> : null}
        <Body soft>{t.pay.extrasHelp}</Body>
        <Button
          kind="secondary"
          icon="add"
          label={t.pay.addExtra}
          onPress={() => openRule('extra')}
        />
      </Card>

      <PayPeriodFields
        value={period}
        onChange={(next) => {
          setPeriod(next);
          // A payday belongs to one length of pay period.
          const kept = next?.every === options.period?.every ? options.payday : undefined;
          if (isPeriod(next)) save({ period: next, payday: kept });
        }}
      />
      {now ? (
        <Card title={t.pay.paydayLabel}>
          {payday ? (
            <DateField
              label={t.pay.paydayLabel}
              value={payday}
              onChange={(date) => save({ payday: { date, periodStart: now.start } })}
            />
          ) : (
            <Button
              kind="secondary"
              icon="add"
              label={t.pay.addPayday}
              onPress={() => save({ payday: { date: now.end, periodStart: now.start } })}
            />
          )}
          <Body soft>{t.pay.paydayHelp}</Body>
        </Card>
      ) : null}

      <Card title={t.pay.sleepIns}>
        <Choices
          label={t.pay.sleepInPay}
          value={options.hourly?.sleep_in ?? 'active'}
          onChange={(sleep_in) => save({ hourly: { ...options.hourly, sleep_in } })}
          options={(['active', 'all', 'none'] as const satisfies HourlyPay[]).map((value) => ({
            ...{ value, label: t.pay.sleepInPays[value] },
          }))}
        />
        <SwitchRow
          label={t.pay.bedroom}
          help={t.pay.bedroomHelp}
          value={options.suitableSleepingFacilities !== false}
          onChange={(suitableSleepingFacilities) => save({ suitableSleepingFacilities })}
        />
      </Card>

      <Card title={t.pay.details}>
        <Choices
          label={t.pay.combine}
          value={options.combine ?? 'stack'}
          onChange={(combine) => save({ combine })}
          options={(['stack', 'highest'] as const).map((value) => ({
            ...{ value, label: t.pay.combines[value] },
          }))}
        />
        <Choices
          label={t.pay.clocks}
          value={options.clockChangePay ?? 'real'}
          onChange={(clockChangePay) => save({ clockChangePay })}
          options={(['real', 'flat'] as const).map((value) => ({
            ...{ value, label: t.pay.clockPays[value] },
          }))}
        />
        <Choices
          label={t.pay.holidayPay}
          value={options.holidayPay ?? 'taken'}
          onChange={(holidayPay) => save({ holidayPay })}
          options={(['taken', 'rolled_up', 'none'] as const)
            // The law only allows it for irregular hours.
            .filter((value) => value !== 'rolled_up' || job.hours === 'irregular')
            .map((value) => ({ value, label: t.pay.holidayPays[value] }))}
        />
        <Choices
          label={t.pay.band}
          help={t.pay.bandHelp}
          value={band}
          onChange={(next) => store.change('pay', () => store.saveSetting('wageBand', next))}
          options={bands.map((value) => ({
            ...{ value, label: t.pay.bands[value] },
            detail: t.pay.bandRate(value, wage.known ? wage.rule.rates : null),
          }))}
        />
      </Card>
    </Screen>
  );
}
