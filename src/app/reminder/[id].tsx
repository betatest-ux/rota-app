import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import type { ReminderKind, ReminderSound } from '@/db/schema';
import type { NewRow } from '@/db/store';
import { wallClock } from '@/domain/time/london';
import { t } from '@/i18n/en-GB';
import { useCalendar, useLive } from '@/services/calendar/CalendarProvider';
import { type Reminder, readNotices } from '@/services/reminders/reminders';
import { Button } from '@/ui/Button';
import { Body, Card, Notice } from '@/ui/Card';
import { CheckRow, Choices, Field, SwitchRow } from '@/ui/Field';
import { Screen } from '@/ui/Screen';
import { ShiftMark, lookOf } from '@/ui/ShiftMark';
import { TimeField } from '@/ui/TimeField';
import { confirm } from '@/ui/confirm';
import { useLeaveCheck } from '@/ui/useLeaveCheck';
import { useNow } from '@/ui/useNow';

const leads = [15, 30, 45, 60, 90, 120, 180, 240, 480] as const;
const OTHER = 0;
const LONGEST = 2880;
const sounds = Object.keys(t.reminders.sounds) as ReminderSound[];
type Draft = {
  row: NewRow<'reminder'>;
  /** Typed when none of the usual lengths will do. */
  other: string | null;
  some: boolean;
};

export default function ReminderScreen() {
  const params = useLocalSearchParams<{ id: string; kind?: ReminderKind }>();
  const { store, actions, keeper } = useCalendar();
  const isNew = params.id === 'new';
  const now = useNow();
  const jobs = useLive((each) => each.jobs());
  const types = useLive((each) => each.shiftTypes());
  const [first] = useState((): Draft | null => {
    if (!isNew) {
      const row = store.get('reminder', params.id);
      if (!row) return null;
      const length = 'minutesBefore' in row.lead ? row.lead.minutesBefore : 60;
      const usual = leads.some((each) => each === length);
      return { row, other: usual ? null : String(length), some: row.shiftTypeIds.length > 0 };
    }
    const kind = params.kind ?? 'shift';
    const pay = kind === 'payday' || kind === 'pay_end';
    return {
      row: {
        ...{ id: actions.newId(), kind, jobId: null, shiftTypeIds: [], enabled: true },
        ...{ loud: false, sound: 'phone' },
        lead: pay ? { daysBefore: 0, time: '09:00' } : { minutesBefore: 60 },
      },
      ...{ other: null, some: false },
    };
  });
  const [draft, setDraft] = useState(first);
  const [testing, setTesting] = useState(false);
  const leave = useLeaveCheck(isNew || JSON.stringify(draft) !== JSON.stringify(first));
  if (!draft) {
    return (
      <Screen>
        <Body>{t.edit.gone}</Body>
      </Screen>
    );
  }
  const { row, other, some } = draft;
  const { kind, lead, loud, sound } = row;
  const change = (part: Partial<Draft['row']>) => setDraft({ ...draft, row: { ...row, ...part } });
  const pay = kind === 'payday' || kind === 'pay_end';
  const clock = 'time' in lead ? lead : null;

  const minutes = other === null || clock ? null : Number(other);
  const minutesOk =
    minutes === null || (Number.isInteger(minutes) && minutes >= 1 && minutes <= LONGEST);
  const typesOk = !some || row.shiftTypeIds.length > 0;
  const ready = minutesOk && typesOk;
  const done: Reminder = {
    ...row,
    ...{ jobId: row.jobId ?? null, updatedAt: 0 },
    lead: minutes === null ? lead : { minutesBefore: minutes },
  };
  const payReady =
    !pay ||
    jobs.some(({ payOptions }) =>
      kind === 'payday' ? payOptions.period && payOptions.payday : payOptions.period,
    );
  const [next] = ready ? readNotices(store, now * 60_000, [{ ...done, enabled: true }], 1) : [];
  const nextAt = next && wallClock(next.at / 60_000);

  const allow = () => void keeper.phone.askForReminders(loud).catch(() => undefined);

  return (
    <Screen
      footer={
        <>
          {isNew ? null : (
            <Button
              kind="danger"
              icon="bin"
              label={t.edit.remove}
              accessibilityLabel={t.reminders.remove}
              onPress={() =>
                confirm(t.reminders.removeTitle, t.reminders.removeDetail, t.edit.remove, () => {
                  leave();
                  store.change('reminder', () => store.remove('reminder', row.id));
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
              const { updatedAt: _, ...saved } = done;
              store.change('reminder', () => store.save('reminder', saved));
              allow();
              router.back();
            }}
          />
        </>
      }
    >
      <Stack.Screen options={{ title: t.reminders.kinds[kind] }} />
      {isNew ? null : (
        <SwitchRow
          label={t.reminders.on}
          value={row.enabled}
          onChange={(enabled) => change({ enabled })}
        />
      )}
      {payReady ? null : <Notice>{t.reminders.needsPay}</Notice>}
      {jobs.length > 1 && kind !== 'appointment' ? (
        <Choices
          label={t.reminders.job}
          value={row.jobId ?? ''}
          onChange={(jobId) => change({ jobId: jobId || null })}
          options={[
            { value: '', label: t.reminders.allJobs },
            ...jobs.map(({ id, name }) => ({ value: id, label: name })),
          ]}
        />
      ) : null}
      {kind === 'shift' ? (
        <Card>
          <Choices
            label={t.reminders.which}
            value={some}
            onChange={(next) =>
              setDraft({ ...draft, some: next, row: { ...row, shiftTypeIds: [] } })
            }
            options={[
              { value: false, label: t.reminders.whichAll },
              { value: true, label: t.reminders.whichSome },
            ]}
          />
          {some
            ? types
                .filter(({ status, id }) => status === 'planned' || row.shiftTypeIds.includes(id))
                .map((type) => (
                  <CheckRow
                    key={type.id}
                    label={type.name}
                    mark={<ShiftMark look={lookOf(type, undefined)} />}
                    checked={row.shiftTypeIds.includes(type.id)}
                    onChange={(checked) =>
                      change({
                        shiftTypeIds: checked
                          ? [...row.shiftTypeIds, type.id]
                          : row.shiftTypeIds.filter((id) => id !== type.id),
                      })
                    }
                  />
                ))
            : null}
          {typesOk ? null : <Body soft>{t.reminders.noneChosen}</Body>}
        </Card>
      ) : null}

      <Card title={t.reminders.when}>
        {pay ? null : (
          <Choices
            hideLabel
            label={t.reminders.when}
            value={clock ? 'clock' : 'before'}
            onChange={(next) =>
              change({
                lead: next === 'clock' ? { daysBefore: 1, time: '20:00' } : { minutesBefore: 60 },
              })
            }
            options={[
              { value: 'before', label: t.reminders.before },
              { value: 'clock', label: t.reminders.clock },
            ]}
          />
        )}
        {clock ? (
          <>
            <Choices
              label={t.reminders.day}
              value={clock.daysBefore}
              onChange={(daysBefore) => change({ lead: { ...clock, daysBefore } })}
              options={[0, 1, 2, 3].map((value) => ({
                ...{ value, label: t.reminders.leadDays(value) },
              }))}
            />
            <TimeField
              label={t.reminders.time}
              value={clock.time}
              onChange={(time) => change({ lead: { ...clock, time } })}
            />
          </>
        ) : (
          <>
            <Choices
              label={t.reminders.howLong}
              value={
                other !== null || !('minutesBefore' in lead)
                  ? OTHER
                  : (leads.find((each) => each === lead.minutesBefore) ?? OTHER)
              }
              onChange={(minutesBefore) =>
                minutesBefore === OTHER
                  ? setDraft({ ...draft, other: '' })
                  : setDraft({ ...draft, other: null, row: { ...row, lead: { minutesBefore } } })
              }
              options={[
                ...leads.map((value) => ({ value, label: t.reminders.leads(value) })),
                { value: OTHER, label: t.reminders.otherLead },
              ]}
            />
            {other === null ? null : (
              <Field
                label={t.reminders.minutes}
                value={other}
                keyboardType="number-pad"
                maxLength={4}
                onChangeText={(text) => setDraft({ ...draft, other: text })}
              />
            )}
            {minutesOk || other === '' ? null : <Notice>{t.reminders.badMinutes}</Notice>}
          </>
        )}
        {ready ? (
          <Body>
            {next && nextAt
              ? t.reminders.next(
                  `${t.dates.day(nextAt.date)}, ${t.dates.spokenTime(nextAt.time)}`,
                  next.title,
                )
              : t.reminders.noNext}
          </Body>
        ) : null}
      </Card>

      <Card title={t.reminders.sound}>
        <SwitchRow
          label={t.reminders.loud}
          help={t.reminders.loudHelp[keeper.phone.loudness]}
          value={loud}
          onChange={(next) =>
            // The phone's own sound is often a single short ping, which is no alarm.
            change({
              loud: next,
              sound: next && sound === 'phone' ? 'beeps' : next ? sound : 'phone',
            })
          }
        />
        <Choices
          hideLabel
          label={t.reminders.sound}
          value={sound}
          onChange={(next) => change({ sound: next })}
          options={sounds
            .filter((each) => !loud || each !== 'phone')
            .map((value) => ({ value, label: t.reminders.sounds[value] }))}
        />
        <Button
          kind="secondary"
          icon="bell"
          label={t.reminders.test}
          onPress={() => {
            void (async () => {
              if (!(await keeper.phone.askForReminders(loud))) return;
              await keeper.phone.testReminder(sound, loud);
              setTesting(true);
            })().catch(() => undefined);
          }}
        />
        {testing ? <Body>{t.reminders.testSet}</Body> : null}
      </Card>
      <Body soft>{t.reminders.honest}</Body>
    </Screen>
  );
}
