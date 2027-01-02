import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { NewRow, Row } from '@/db/store';
import { hoursToType, parseHours, parsePounds, poundsToType } from '@/domain/pay/money';
import type { SegmentKind } from '@/domain/shifts/duty';
import { t } from '@/i18n/en-GB';
import { workingTimeOn } from '@/rules';
import { useCalendar } from '@/services/calendar/CalendarProvider';
import { savePayRule } from '@/services/pay/pay';
import { Button } from '@/ui/Button';
import { Body, Card, Notice } from '@/ui/Card';
import { Choices, Field, SwitchRow } from '@/ui/Field';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { DateField, TimeField } from '@/ui/TimeField';
import { confirm } from '@/ui/confirm';
import { DayPicker } from '@/ui/pay/DayPicker';
import { space } from '@/ui/theme';
import { useLeaveCheck } from '@/ui/useLeaveCheck';
import { useToday } from '@/ui/useNow';

type Rule = NewRow<'pay_rule'>;
/** What is typed stays as it was typed until it is saved. */
type Draft = { rule: Rule; amount: string; percent: string; after: string; asPercent: boolean };
type Template = keyof typeof t.pay.templates;

const LONGEST = 744; // Hours in a month of 31 days.
const blank = (id: string, jobId: string, effectiveFrom: string): Rule => ({
  ...{ id, jobId, effectiveFrom, kind: 'enhancement', priority: 0 },
  ...{ segmentKinds: [], days: [], bankHolidays: false, wholeShift: false },
});
const draftOf = (rule: Rule): Draft => ({
  rule,
  amount: rule.amount == null ? '' : poundsToType(rule.amount),
  percent: rule.basisPoints == null ? '' : String(rule.basisPoints / 100),
  after: rule.overtimeAfterMinutes == null ? '' : hoursToType(rule.overtimeAfterMinutes),
  asPercent: rule.basisPoints != null,
});
const flat = (segmentKinds: SegmentKind[]) => ({ kind: 'flat' as const, segmentKinds });

export default function PayRuleScreen() {
  const params = useLocalSearchParams<{
    id: string;
    job?: string;
    kind?: 'base' | 'extra';
    replaces?: string;
  }>();
  const jobId = params.job ?? '';
  const { store, actions } = useCalendar();
  const today = useToday();
  const isNew = params.id === 'new';
  const [job] = useState(() => store.get('job', jobId));
  const [replaces] = useState((): Row<'pay_rule'> | undefined =>
    params.replaces ? store.get('pay_rule', params.replaces) : undefined,
  );
  const [night] = useState(() => {
    const found = workingTimeOn(job?.nation ?? 'england', today);
    return found.known ? found.rule.adult : { nightStart: '20:00', nightEnd: '08:00' };
  });
  const [first] = useState((): Draft | null => {
    if (!isNew) {
      const rule = store.get('pay_rule', params.id);
      return rule ? draftOf(rule) : null;
    }
    const id = actions.newId();
    if (replaces) return draftOf({ ...replaces, id, effectiveFrom: today, effectiveTo: null });
    // A first rate covers the shifts already in the rota, and so do the extras that go with it.
    const base = store.payRules(jobId).filter((each) => each.kind === 'base');
    const earliest = [job?.startDate, store.firstShift(), today].filter((date) => !!date).sort()[0];
    const known = base.at(-1)?.effectiveFrom;
    if (params.kind !== 'base') return draftOf(blank(id, jobId, known ?? earliest ?? today));
    const from = known ? today : (earliest ?? today);
    return draftOf({ ...blank(id, jobId, from), kind: 'base' });
  });
  const [draft, setDraft] = useState(first);
  // A new extra starts by asking what it is for, which fills in most of the rest.
  const [template, setTemplate] = useState<Template | null>(
    isNew && !replaces && params.kind !== 'base' ? null : 'other',
  );
  const leave = useLeaveCheck(JSON.stringify(draft) !== JSON.stringify(first));
  if (!draft || !job) {
    return (
      <Screen>
        <Body>{t.edit.gone}</Body>
      </Screen>
    );
  }
  const { rule, amount, percent, after, asPercent } = draft;
  const { kind } = rule;
  const set = (part: Partial<Draft>) => setDraft({ ...draft, ...part });
  const change = (part: Partial<Rule>) => set({ rule: { ...rule, ...part } });

  const start = (next: Template) => {
    const starting = blank(rule.id, rule.jobId, rule.effectiveFrom);
    const parts: Record<Template, Partial<Rule>> = {
      night: { fromTime: night.nightStart, toTime: night.nightEnd },
      weekend: { days: [5, 6] },
      saturday: { days: [5] },
      sunday: { days: [6] },
      bankHoliday: { bankHolidays: true },
      overtime: { kind: 'overtime', overtimePer: 'week' },
      sleep_in: flat(['sleep_in']),
      on_call_home: flat(['on_call_home']),
      on_call_site: flat(['on_call_site']),
      shift: flat([]),
      other: {},
    };
    const contract = next === 'overtime' ? job.contractedWeeklyMinutes : null;
    setTemplate(next);
    set({
      rule: { ...starting, ...parts[next] },
      after: contract === null ? '' : hoursToType(contract),
    });
  };

  const percentage = kind !== 'base' && kind !== 'flat' && asPercent;
  const money = parsePounds(amount, kind === 'flat' ? 2 : 4);
  const basisPoints = percent.trim() === '' ? NaN : Math.round(Number(percent) * 100);
  const extraOk = percentage
    ? basisPoints > 0 && basisPoints <= 50_000
    : money !== null && money > 0;
  const afterMinutes = kind === 'overtime' ? parseHours(after, LONGEST) : null;
  const afterOk = kind !== 'overtime' || afterMinutes !== null;
  const datesOk = !rule.effectiveTo || rule.effectiveTo >= rule.effectiveFrom;
  const done: Rule = {
    ...rule,
    amount: percentage ? null : money,
    basisPoints: percentage ? basisPoints : null,
    overtimeAfterMinutes: afterMinutes,
  };
  const ready = template !== null && extraOk && afterOk && datesOk;
  const typed = percentage ? percent !== '' : amount !== '';
  const timed = !!rule.fromTime && !!rule.toTime;
  const kindChoices = (none: string) => [
    { value: 'all', label: none },
    ...(Object.keys(t.pay.kinds) as SegmentKind[]).map((value) => ({
      ...{ value, label: t.pay.kinds[value] },
    })),
  ];

  return (
    <Screen
      footer={
        <>
          {isNew ? null : (
            <Button
              kind="danger"
              icon="bin"
              label={t.edit.remove}
              onPress={() =>
                confirm(t.pay.removeTitle, t.pay.removeDetail, t.edit.remove, () => {
                  leave();
                  store.change('pay', () => store.remove('pay_rule', rule.id));
                  router.back();
                })
              }
            />
          )}
          <Button
            grow
            label={t.edit.save}
            disabled={!ready}
            onPress={() => {
              leave();
              savePayRule(store, done, replaces);
              router.back();
            }}
          />
        </>
      }
    >
      <Stack.Screen options={{ title: t.pay.ruleTitles[kind] }} />
      {isNew && !replaces && params.kind !== 'base' ? (
        <Choices
          label={t.pay.whatFor}
          value={template}
          onChange={start}
          options={(Object.keys(t.pay.templates) as Template[]).map((value) => ({
            ...{ value, label: t.pay.templates[value] },
          }))}
        />
      ) : null}
      {template === null ? null : (
        <>
          {kind === 'overtime' ? (
            <Card>
              <Choices
                label={t.pay.per}
                value={rule.overtimePer ?? 'week'}
                onChange={(overtimePer) => change({ overtimePer })}
                options={(['day', 'week', 'month', 'pay_period'] as const).map((value) => ({
                  ...{ value, label: t.pay.pers[value] },
                }))}
              />
              <Field
                label={t.pay.after}
                value={after}
                keyboardType="decimal-pad"
                maxLength={6}
                onChangeText={(text) => set({ after: text })}
              />
              {afterOk ? null : <Notice>{t.pay.badAfter}</Notice>}
            </Card>
          ) : null}

          {kind === 'enhancement' || kind === 'overtime' ? (
            <Choices
              label={t.pay.extraAs}
              value={asPercent}
              onChange={(next) => set({ asPercent: next })}
              options={[
                { value: false, label: t.pay.extraKinds.amount },
                { value: true, label: t.pay.extraKinds.percent },
              ]}
            />
          ) : null}
          {percentage ? (
            <Field
              label={t.pay.extraPercent}
              help={t.pay.extraPercentHelp}
              value={percent}
              keyboardType="decimal-pad"
              maxLength={6}
              onChangeText={(text) => set({ percent: text.replace(',', '.') })}
            />
          ) : (
            <Field
              label={
                kind === 'base'
                  ? t.pay.amountAnHour
                  : kind === 'flat'
                    ? t.pay.amount
                    : t.pay.extraAmount
              }
              help={kind === 'base' || kind === 'flat' ? undefined : t.pay.extraAmountHelp}
              value={amount}
              keyboardType="decimal-pad"
              maxLength={10}
              onChangeText={(text) => set({ amount: text })}
            />
          )}
          {typed && !extraOk ? (
            <Notice>{percentage ? t.pay.badPercent : t.pay.badAmount}</Notice>
          ) : null}

          {kind === 'enhancement' ? (
            <Card title={t.pay.whenIsIt}>
              <DayPicker
                label={t.pay.days}
                help={t.pay.daysHelp}
                value={rule.days}
                onChange={(days) => change({ days })}
              />
              <SwitchRow
                label={t.pay.onBankHolidays}
                value={rule.bankHolidays}
                onChange={(bankHolidays) => change({ bankHolidays })}
              />
              <SwitchRow
                label={t.pay.atTimes}
                value={timed}
                onChange={(on) =>
                  change({
                    fromTime: on ? night.nightStart : null,
                    toTime: on ? night.nightEnd : null,
                  })
                }
              />
              {timed ? (
                <View style={styles.times}>
                  <TimeField
                    label={t.pay.fromTime}
                    value={rule.fromTime!}
                    onChange={(fromTime) => change({ fromTime })}
                  />
                  <TimeField
                    label={t.pay.toTime}
                    value={rule.toTime!}
                    onChange={(toTime) => change({ toTime })}
                  />
                </View>
              ) : null}
              <SwitchRow
                label={t.pay.whole}
                help={t.pay.wholeHelp}
                value={rule.wholeShift}
                onChange={(wholeShift) => change({ wholeShift })}
              />
            </Card>
          ) : null}

          {kind === 'overtime' || (kind === 'flat' && template !== 'other') ? null : (
            <Choices
              label={t.pay.workKind}
              value={rule.segmentKinds.length === 0 ? 'all' : rule.segmentKinds[0]!}
              onChange={(value) =>
                change({ segmentKinds: value === 'all' ? [] : [value as SegmentKind] })
              }
              options={kindChoices(kind === 'flat' ? t.pay.eachShift : t.pay.allWork)}
            />
          )}

          <DateField
            label={t.pay.starts}
            value={rule.effectiveFrom}
            onChange={(effectiveFrom) => change({ effectiveFrom })}
          />
          {kind === 'base' ? (
            <Body soft>{t.pay.rateHelp}</Body>
          ) : rule.effectiveTo ? (
            <>
              <DateField
                label={t.pay.ends}
                value={rule.effectiveTo}
                onChange={(effectiveTo) => change({ effectiveTo })}
              />
              <Button
                kind="quiet"
                label={t.edit.removeDate}
                accessibilityLabel={`${t.pay.ends}: ${t.edit.removeDate}`}
                onPress={() => change({ effectiveTo: null })}
              />
            </>
          ) : (
            <Button
              kind="quiet"
              icon="add"
              label={t.pay.addEnd}
              onPress={() => change({ effectiveTo: today })}
            />
          )}
          {datesOk ? null : <Notice>{t.pay.badDates}</Notice>}
          {ready && kind !== 'base' ? (
            <Text kind="strong">
              {t.pay.describe(done as Parameters<typeof t.pay.describe>[0])}
            </Text>
          ) : null}
          {isNew || kind === 'base' ? null : (
            <>
              <Button
                kind="secondary"
                label={t.pay.changes}
                onPress={() =>
                  router.replace({
                    pathname: '/pay-rule/[id]',
                    params: { id: 'new', job: rule.jobId, replaces: rule.id },
                  })
                }
              />
              <Body soft>{t.pay.changeHelp}</Body>
            </>
          )}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  times: { flexDirection: 'row', flexWrap: 'wrap', gap: space.m },
});
