import * as Linking from 'expo-linking';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Row } from '@/db/store';
import { hoursToType, parseHours, parsePounds, poundsToType } from '@/domain/pay/money';
import { type Payslip, comparePayslip } from '@/domain/payslip/compare';
import type { Suspect } from '@/domain/payslip/explain';
import type { Period } from '@/domain/time/periods';
import { t } from '@/i18n/en-GB';
import { links } from '@/links';
import { useCalendar, useLive } from '@/services/calendar/CalendarProvider';
import {
  type PayEstimate,
  explainPayslip,
  readPay,
  readPayslip,
  removePayslip,
  savePayslip,
} from '@/services/pay/pay';
import { Button, IconButton } from '@/ui/Button';
import { Body, Card, LinkRow, Notice } from '@/ui/Card';
import { Field, NotesField } from '@/ui/Field';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { ShiftRow } from '@/ui/calendar/Entries';
import { useLooks } from '@/ui/calendar/useLooks';
import { confirm } from '@/ui/confirm';
import { space } from '@/ui/theme';
import { useLeaveCheck } from '@/ui/useLeaveCheck';
import { useNow } from '@/ui/useNow';

type Job = Row<'job'>;
type Typed = {
  hours: string;
  gross: string;
  net: string;
  note: string;
  deductions: { name: string; amount: string }[];
};
const MOST_HOURS = 999;
const empty = (text: string) => text.trim() === '';

/** Null while anything typed could not be an amount, or there is no gross pay yet. */
function read(typed: Typed): Payslip | null {
  const gross = parsePounds(typed.gross);
  const net = empty(typed.net) ? null : parsePounds(typed.net);
  const minutes = empty(typed.hours) ? null : parseHours(typed.hours, MOST_HOURS);
  const deductions = typed.deductions
    .filter(({ name, amount }) => !empty(name) || !empty(amount))
    .map(({ name, amount }) => ({ name: name.trim(), amount: parsePounds(amount) }));
  const sure = deductions.flatMap(({ name, amount }) =>
    amount === null ? [] : [{ name, amount }],
  );
  const bad =
    gross === null ||
    (net === null && !empty(typed.net)) ||
    (minutes === null && !empty(typed.hours)) ||
    sure.length < deductions.length;
  return bad ? null : { gross, net, minutes, deductions: sure };
}

export default function PayslipScreen() {
  const { id, start, end } = useLocalSearchParams<{ id: string; start: string; end: string }>();
  const { store } = useCalendar();
  const now = useNow();
  const period: Period = { start, end };
  const job = useLive((each) => each.get('job', id), [id]);
  const [saved] = useState(() => readPayslip(store, id, period));
  const [first] = useState((): Typed => {
    if (!saved) return { hours: '', gross: '', net: '', note: '', deductions: [] };
    return {
      hours: saved.minutes === null ? '' : hoursToType(saved.minutes),
      gross: poundsToType(saved.gross),
      net: saved.net === null ? '' : poundsToType(saved.net),
      note: saved.note ?? '',
      deductions: saved.deductions.map(({ name, amount }) => ({
        ...{ name, amount: poundsToType(amount) },
      })),
    };
  });
  const [typed, setTyped] = useState(first);
  const leave = useLeaveCheck(JSON.stringify(typed) !== JSON.stringify(first));
  const estimate = useLive(
    (each) => (job ? readPay(each, { job, period, now }) : null),
    [job, start, end, now],
  );
  if (!job) {
    return (
      <Screen>
        <Body>{t.edit.gone}</Body>
      </Screen>
    );
  }
  const change = (part: Partial<Typed>) => setTyped({ ...typed, ...part });
  const payslip = read(typed);
  const badHours = !empty(typed.hours) && parseHours(typed.hours, MOST_HOURS) === null;
  const amounts = [typed.gross, typed.net, ...typed.deductions.map(({ amount }) => amount)];
  const badMoney = amounts.some((text) => !empty(text) && parsePounds(text) === null);
  const changeDeduction = (at: number, part: Partial<Typed['deductions'][number]>) =>
    change({
      deductions: typed.deductions.map((each, i) => (i === at ? { ...each, ...part } : each)),
    });

  return (
    <Screen
      footer={
        <>
          {saved ? (
            <Button
              kind="danger"
              icon="bin"
              label={t.edit.remove}
              onPress={() =>
                confirm(t.pay.removeSlipTitle, t.pay.removeSlipDetail, t.edit.remove, () => {
                  leave();
                  removePayslip(store, id, period);
                  router.back();
                })
              }
            />
          ) : null}
          <Button
            grow
            label={t.edit.save}
            disabled={payslip === null}
            onPress={() => {
              if (!payslip) return;
              leave();
              savePayslip(store, job, period, { ...payslip, note: typed.note.trim() || null });
              router.back();
            }}
          />
        </>
      }
    >
      <Stack.Screen options={{ title: t.pay.payslip }} />
      <Text kind="heading">{t.pay.payslipTitle(start, end)}</Text>
      <Field
        label={t.pay.slipGross}
        help={t.pay.slipGrossHelp}
        value={typed.gross}
        keyboardType="decimal-pad"
        maxLength={12}
        onChangeText={(gross) => change({ gross })}
      />
      <Field
        label={t.pay.slipHours}
        help={t.pay.slipHoursHelp}
        value={typed.hours}
        keyboardType="numbers-and-punctuation"
        maxLength={6}
        onChangeText={(hours) => change({ hours })}
      />
      {badHours ? <Notice>{t.pay.badHours}</Notice> : null}
      {badMoney ? <Notice>{t.pay.badMoney}</Notice> : null}

      {payslip && estimate ? (
        'pay' in estimate ? (
          <Compared job={job} period={period} payslip={payslip} estimate={estimate} />
        ) : (
          <Card title={t.pay.compare}>
            <Body>{t.pay.noEstimate}</Body>
            <Body>{t.pay.needsRate(estimate.missingRateOn)}</Body>
          </Card>
        )
      ) : null}

      <Card title={t.pay.slipDeductions}>
        <Body soft>{t.pay.slipDeductionsHelp}</Body>
        {typed.deductions.map(({ name, amount }, i) => (
          <View key={i} style={styles.deduction}>
            <View style={styles.grow}>
              <Field
                label={t.pay.deductionName}
                value={name}
                maxLength={60}
                onChangeText={(text) => changeDeduction(i, { name: text })}
              />
              <Field
                label={t.pay.deductionAmount}
                value={amount}
                keyboardType="decimal-pad"
                maxLength={12}
                onChangeText={(text) => changeDeduction(i, { amount: text })}
              />
            </View>
            <IconButton
              icon="bin"
              label={t.pay.removeDeduction(name)}
              onPress={() => change({ deductions: typed.deductions.filter((_, at) => at !== i) })}
            />
          </View>
        ))}
        <Button
          kind="secondary"
          icon="add"
          label={t.pay.addDeduction}
          onPress={() => change({ deductions: [...typed.deductions, { name: '', amount: '' }] })}
        />
        <Field
          label={t.pay.slipNet}
          help={t.pay.slipNetHelp}
          value={typed.net}
          keyboardType="decimal-pad"
          maxLength={12}
          onChangeText={(net) => change({ net })}
        />
        {payslip ? <AddsUp payslip={payslip} /> : null}
      </Card>
      <NotesField value={typed.note} onChangeText={(note) => change({ note })} />
    </Screen>
  );
}

function AddsUp({ payslip }: { payslip: Payslip }) {
  const { addsUp, takeHome } = comparePayslip(payslip, { total: 0, paidMinutes: 0 });
  if (addsUp === null) return null;
  return addsUp ? <Body>{t.pay.addsUp}</Body> : <Notice>{t.pay.doesNotAddUp(takeHome)}</Notice>;
}

function Compared(props: { job: Job; period: Period; payslip: Payslip; estimate: PayEstimate }) {
  const { job, period, payslip, estimate } = props;
  const { pay, leave } = estimate;
  const looks = useLooks();
  const paidMinutes = pay.paidMinutes + leave.minutes;
  const found = comparePayslip(payslip, { total: estimate.total, paidMinutes });
  const suspects = useLive(
    (store) => explainPayslip(store, { job, period, difference: found }),
    [job, period.start, period.end, found.gross, found.minutes],
  );
  const shifts = useLive(
    (store) => new Map(suspects.map(({ id }) => [id, store.get('shift', id)])),
    [suspects],
  );
  const rules = useLive((store) => store.payRules(job.id), [job.id]);
  const differs = found.result === 'less' || found.result === 'more';
  const reasons = [...new Set(suspects.map(({ reason }) => reason))];
  const suspect = ({ id }: Suspect) => {
    const shift = shifts.get(id);
    if (shift) return <ShiftRow key={id} withDate shift={shift} looks={looks} />;
    const rule = rules.find((each) => each.id === id);
    return rule ? (
      <Text key={id} kind="strong">
        {t.pay.describe(rule)}
      </Text>
    ) : null;
  };
  const site = (label: string, url: string) => (
    <LinkRow outside icon="care" label={label} onPress={() => void Linking.openURL(url)} />
  );
  return (
    <Card title={t.pay.compare}>
      <Body>{t.pay.appSays(estimate.total, paidMinutes)}</Body>
      {found.result === 'less' ? (
        <Notice>{t.pay.results.less(found)}</Notice>
      ) : (
        <Body>{t.pay.results[found.result](found)}</Body>
      )}
      {found.minutes === null ? null : <Body>{t.pay.hoursDiffer(found.minutes)}</Body>}
      {reasons.map((reason, i) => {
        const own = suspects.filter((each) => each.reason === reason);
        return (
          <View key={reason} style={styles.reason}>
            {i > 0 ? <Text kind="strong">{t.pay.explainsOr}</Text> : null}
            <Body>{t.pay.explains[reason](own.length > 1)}</Body>
            {own.map(suspect)}
          </View>
        );
      })}
      {differs ? (
        <>
          <Text kind="strong">{t.pay.lookFor}</Text>
          {t.pay.reasons.map((reason) => (
            <Body key={reason}>{`• ${reason}`}</Body>
          ))}
          {site(t.pay.slipGuide, links.payslipGuide)}
          {site(t.pay.slipChecker, links.payslipChecker)}
          {found.result === 'less' ? site(t.pay.raise, links.grievance) : null}
        </>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  deduction: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  grow: { flex: 1, gap: space.s },
  reason: { gap: space.s },
});
