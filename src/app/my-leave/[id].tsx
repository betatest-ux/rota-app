import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import type { PayOptions } from '@/db/schema';
import { hoursToType, parseHours } from '@/domain/pay/money';
import { t } from '@/i18n/en-GB';
import { useCalendar, useLive } from '@/services/calendar/CalendarProvider';
import { contractMinutes, leaveYearId, leaveYearOn } from '@/services/leave/leave';
import { Button } from '@/ui/Button';
import { Body, Card, LinkRow, Notice } from '@/ui/Card';
import { Choices, Field } from '@/ui/Field';
import { Screen } from '@/ui/Screen';
import { DateField } from '@/ui/TimeField';
import { useLeaveCheck } from '@/ui/useLeaveCheck';
import { useToday } from '@/ui/useNow';

type Leave = NonNullable<PayOptions['leave']>;
const dayIn = (date: string): Leave => ({
  ...{ startMonth: Number(date.slice(5, 7)), startDay: Number(date.slice(8)) },
});
const common = { april: dayIn('2026-04-01'), january: dayIn('2026-01-01') };
const same = (a: Leave | undefined, b: Leave | null) =>
  a?.startMonth === b?.startMonth && a?.startDay === b?.startDay;
const number = (text: string) => (text.trim() === '' ? NaN : Number(text.replace(',', '.')));
const MOST_HOURS = 9999;

export default function MyLeaveScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { store } = useCalendar();
  const today = useToday();
  const job = useLive((each) => each.get('job', id), [id]);
  const [first] = useState(() => {
    const saved = store.get('job', id);
    const year = saved && leaveYearOn(saved, today);
    const own = year ? store.get('leave_year', leaveYearId(id, year)) : undefined;
    const minutes = year ? contractMinutes(store, id, year) : null;
    return {
      leave: saved?.payOptions.leave,
      days: String(saved?.payOptions.leave?.daysPerWeek ?? ''),
      unit: (minutes === null ? 'law' : 'hours') as 'law' | 'hours' | 'weeks' | 'days',
      amount: minutes === null ? '' : hoursToType(minutes),
      dayLength: '',
      carried: own?.carriedOverMinutes ? hoursToType(own.carriedOverMinutes) : '',
    };
  });
  const [draft, setDraft] = useState(first);
  const [other, setOther] = useState(false);
  const done = useLeaveCheck(JSON.stringify(draft) !== JSON.stringify(first));
  if (!job) {
    return (
      <Screen>
        <Body>{t.edit.gone}</Body>
      </Screen>
    );
  }
  const change = (part: Partial<typeof draft>) => setDraft({ ...draft, ...part });
  const { leave, days, unit, amount, dayLength, carried } = draft;
  const started = job.startDate ? dayIn(job.startDate) : null;
  const chosen = !leave
    ? null
    : other
      ? 'other'
      : same(leave, common.april)
        ? 'april'
        : same(leave, common.january)
          ? 'january'
          : started && same(leave, started)
            ? 'started'
            : 'other';
  const year = leave ? leaveYearOn({ payOptions: { leave } }, today) : null;

  const daysNumber = number(days);
  const daysOk = days.trim() === '' || (daysNumber >= 0.5 && daysNumber <= 7);
  const weekly = job.contractedWeeklyMinutes;
  const entered = number(amount);
  const entitlement =
    unit === 'hours'
      ? parseHours(amount, MOST_HOURS)
      : unit === 'weeks'
        ? weekly && entered >= 0 && entered <= 52
          ? Math.round(entered * weekly)
          : null
        : unit === 'days'
          ? entered >= 0 && entered <= 366 && parseHours(dayLength, 24)
            ? Math.round(entered * parseHours(dayLength, 24)!)
            : null
          : null;
  const carriedOver = carried.trim() === '' ? 0 : parseHours(carried, MOST_HOURS);
  const ready =
    !!year && daysOk && (unit === 'law' || entitlement !== null) && carriedOver !== null;

  return (
    <Screen
      footer={
        <Button
          grow
          label={t.edit.save}
          disabled={!ready}
          onPress={() => {
            if (!leave || !year) return;
            done();
            const daysPerWeek = days.trim() === '' ? undefined : daysNumber;
            store.change('leave', () => {
              const payOptions = { ...job.payOptions, leave: { ...leave, daysPerWeek } };
              store.save('job', { ...job, payOptions });
              store.save('leave_year', {
                ...{ id: leaveYearId(id, year), jobId: id, unit: 'hours' },
                ...{ startDate: year.start, endDate: year.end },
                ...{ entitlementMinutes: entitlement, carriedOverMinutes: carriedOver ?? 0 },
              });
            });
            router.back();
          }}
        />
      }
    >
      <Choices
        label={t.leave.yearStarts}
        help={t.leave.yearStartsHelp}
        value={chosen}
        onChange={(next) => {
          setOther(next === 'other');
          if (next === 'april' || next === 'january') change({ leave: common[next] });
          else if (next === 'started' && started) change({ leave: started });
          else change({ leave: leave ?? dayIn(today) });
        }}
        options={(['april', 'january', 'started', 'other'] as const)
          .filter((value) => value !== 'started' || started)
          .map((value) => ({ value, label: t.leave.yearChoices[value] }))}
      />
      {chosen === 'other' && year ? (
        <DateField
          label={t.leave.aStart}
          value={year.start}
          onChange={(date) => change({ leave: dayIn(date) })}
        />
      ) : null}

      {year ? (
        <Card title={t.leave.contract}>
          <Body soft>{t.leave.yearNow(year.start, year.end)}</Body>
          <Choices
            hideLabel
            label={t.leave.contract}
            value={unit}
            onChange={(next) => next === unit || change({ unit: next, amount: '' })}
            options={(['law', 'hours', 'weeks', 'days'] as const).map((value) => ({
              ...{ value, label: t.leave.contractChoices[value] },
            }))}
          />
          {unit === 'law' ? (
            job.hours === 'irregular' ? null : (
              <>
                <Field
                  label={t.leave.daysPerWeek}
                  help={t.leave.daysPerWeekHelp}
                  value={days}
                  keyboardType="decimal-pad"
                  maxLength={4}
                  onChangeText={(text) => change({ days: text })}
                />
                {daysOk ? null : <Notice>{t.leave.badDays}</Notice>}
              </>
            )
          ) : (
            <>
              <Field
                label={t.leave.amount[unit]}
                value={amount}
                keyboardType="decimal-pad"
                maxLength={6}
                onChangeText={(text) => change({ amount: text })}
              />
              {unit === 'days' ? (
                <Field
                  label={t.leave.hoursInDay}
                  value={dayLength}
                  keyboardType="decimal-pad"
                  maxLength={5}
                  onChangeText={(text) => change({ dayLength: text })}
                />
              ) : null}
              {unit === 'weeks' && !weekly ? <Notice>{t.leave.needsContract}</Notice> : null}
              {entitlement !== null && unit !== 'hours' ? (
                <Body>{t.leave.comesTo(entitlement)}</Body>
              ) : null}
              {amount !== '' && (unit === 'hours' ? entitlement === null : !(entered >= 0)) ? (
                <Notice>{t.leave.badAmount}</Notice>
              ) : null}
            </>
          )}
          <LinkRow
            icon="work"
            label={t.leave.openJob}
            onPress={() => router.push({ pathname: '/job/[id]', params: { id } })}
          />
        </Card>
      ) : null}
      {year ? (
        <>
          <Field
            label={t.leave.carryOver}
            help={t.leave.carryOverHelp}
            value={carried}
            keyboardType="decimal-pad"
            maxLength={6}
            onChangeText={(text) => change({ carried: text })}
          />
          {carriedOver === null ? <Notice>{t.leave.badAmount}</Notice> : null}
        </>
      ) : null}
    </Screen>
  );
}
