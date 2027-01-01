import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import type { NewRow } from '@/db/store';
import { t } from '@/i18n/en-GB';
import { colourNames } from '@/i18n/en-GB/colours';
import type { Nation } from '@/rules';
import { useCalendar } from '@/services/calendar/CalendarProvider';
import { Button } from '@/ui/Button';
import { Body, Notice } from '@/ui/Card';
import { ColourPicker } from '@/ui/ColourPicker';
import { Choices, Field, Labelled } from '@/ui/Field';
import { Screen } from '@/ui/Screen';
import { PayPeriodFields, isPeriod } from '@/ui/hours/PayPeriodFields';
import { DateField } from '@/ui/TimeField';
import { confirm } from '@/ui/confirm';
import { useLeaveCheck } from '@/ui/useLeaveCheck';
import { useToday } from '@/ui/useNow';

const WEEK = 168;
/** Null if empty, undefined if it cannot be a number of hours in a week. */
function minutesFrom(hours: string): number | null | undefined {
  if (hours.trim() === '') return null;
  const number = Number(hours.trim().replace(',', '.'));
  return number >= 0 && number <= WEEK ? Math.round(number * 60) : undefined;
}

export default function JobScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { store, actions } = useCalendar();
  const isNew = id === 'new';
  const [jobs] = useState(() => store.jobs());
  const [first] = useState((): { row: NewRow<'job'>; hours: string } | null => {
    if (isNew) {
      const used = new Set(jobs.map((job) => job.colour));
      const colour = Object.keys(colourNames).find((each, i) => i % 5 === 0 && !used.has(each));
      const row: NewRow<'job'> = {
        ...{ id: actions.newId(), name: '', colour: colour ?? '#1c6dd0' },
        ...{ nation: jobs[0]?.nation ?? 'england', hours: 'fixed', payOptions: {} },
        position: Math.max(-1, ...jobs.map((job) => job.position)) + 1,
      };
      return { row, hours: '' };
    }
    const row = jobs.find((job) => job.id === id);
    if (!row) return null;
    const minutes = row.contractedWeeklyMinutes;
    return { row, hours: minutes === null ? '' : String(Number((minutes / 60).toFixed(2))) };
  });
  const [draft, setDraft] = useState(first);
  const leave = useLeaveCheck(JSON.stringify(draft) !== JSON.stringify(first));
  if (!draft) {
    return (
      <Screen>
        <Body>{t.edit.gone}</Body>
      </Screen>
    );
  }
  const { row, hours } = draft;
  const change = (part: Partial<NewRow<'job'>>) => setDraft({ hours, row: { ...row, ...part } });
  const minutes = minutesFrom(hours);
  const badPeriod = !isPeriod(row.payOptions.period);
  const badDates = !!row.startDate && !!row.endDate && row.endDate < row.startDate;

  return (
    <Screen
      footer={
        <>
          {isNew || jobs.length === 1 ? null : (
            <Button
              kind="danger"
              icon="bin"
              label={t.edit.remove}
              onPress={() =>
                confirm(t.edit.removeJobTitle, t.edit.removeJobDetail, t.edit.remove, () => {
                  leave();
                  store.change('removeJob', () => store.remove('job', row.id));
                  router.back();
                })
              }
            />
          )}
          <Button
            grow
            label={t.edit.save}
            disabled={row.name.trim() === '' || minutes === undefined || badDates || badPeriod}
            onPress={() => {
              leave();
              store.change('job', () =>
                store.save('job', {
                  ...{ ...row, name: row.name.trim(), contractedWeeklyMinutes: minutes ?? null },
                }),
              );
              router.back();
            }}
          />
        </>
      }
    >
      <Stack.Screen options={{ title: isNew ? t.edit.newJob : t.edit.job }} />
      <Field
        label={t.edit.jobName}
        help={t.edit.jobNameExample}
        value={row.name}
        onChangeText={(name) => change({ name })}
        maxLength={80}
        autoCapitalize="words"
      />
      <ColourPicker value={row.colour} onChange={(colour) => change({ colour })} />
      <Choices
        label={t.edit.nation}
        help={t.edit.nationHelp}
        value={row.nation}
        onChange={(nation) => change({ nation })}
        options={(Object.keys(t.nations) as Nation[]).map((value) => ({
          ...{ value, label: t.nations[value] },
        }))}
      />
      <Choices
        label={t.edit.hours}
        value={row.hours}
        onChange={(kind) => change({ hours: kind })}
        options={(['fixed', 'irregular'] as const).map((value) => ({
          ...{ value, label: t.edit.hoursOptions[value] },
        }))}
      />
      <Field
        label={t.edit.contracted}
        help={t.edit.contractedHelp}
        value={hours}
        onChangeText={(text) => setDraft({ row, hours: text })}
        keyboardType="decimal-pad"
        maxLength={6}
      />
      {minutes === undefined ? <Notice>{t.edit.badHours}</Notice> : null}
      <PayPeriodFields
        value={row.payOptions.period}
        onChange={(period) => change({ payOptions: { ...row.payOptions, period } })}
      />
      <Field
        label={t.edit.employer}
        value={row.employer ?? ''}
        onChangeText={(text) => change({ employer: text || null })}
        maxLength={120}
      />
      <Field
        label={t.edit.workplace}
        value={row.workplace ?? ''}
        onChangeText={(text) => change({ workplace: text || null })}
        maxLength={200}
      />
      <MaybeDate
        label={t.edit.jobStart}
        value={row.startDate ?? null}
        onChange={(startDate) => change({ startDate })}
      />
      <MaybeDate
        label={t.edit.jobEnd}
        value={row.endDate ?? null}
        onChange={(endDate) => change({ endDate })}
      />
      {badDates ? <Notice>{t.edit.badJobDates}</Notice> : null}
      {!isNew && jobs.length === 1 ? <Body soft>{t.edit.lastJob}</Body> : null}
    </Screen>
  );
}

function MaybeDate(props: {
  label: string;
  value: string | null;
  onChange: (date: string | null) => void;
}) {
  const today = useToday();
  const { label, value, onChange } = props;
  if (value === null) {
    return (
      <Labelled label={label}>
        <Button
          kind="secondary"
          icon="add"
          label={t.edit.addDate}
          accessibilityLabel={`${label}: ${t.edit.addDate}`}
          onPress={() => onChange(today)}
        />
      </Labelled>
    );
  }
  return (
    <>
      <DateField label={label} value={value} onChange={onChange} />
      <Button
        kind="quiet"
        label={t.edit.removeDate}
        accessibilityLabel={`${label}: ${t.edit.removeDate}`}
        onPress={() => onChange(null)}
      />
    </>
  );
}
