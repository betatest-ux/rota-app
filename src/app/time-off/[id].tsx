import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import type { TimeOff } from '@/db/schema';
import type { NewRow } from '@/db/store';
import { dayNumber } from '@/domain/calendar/grid';
import { hoursToType, parseHours } from '@/domain/pay/money';
import { t } from '@/i18n/en-GB';
import { useCalendar, useLive } from '@/services/calendar/CalendarProvider';
import {
  cancelTimeOff,
  leaveYearOn,
  plannedMinutes,
  readLeaveYear,
  saveTimeOff,
  shiftsToTakeOff,
} from '@/services/leave/leave';
import { Button } from '@/ui/Button';
import { Body, Card, Notice } from '@/ui/Card';
import { Choices, Field, NotesField } from '@/ui/Field';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { DateField } from '@/ui/TimeField';
import { ShiftRow } from '@/ui/calendar/Entries';
import { useLooks } from '@/ui/calendar/useLooks';
import { confirm } from '@/ui/confirm';
import { useLeaveCheck } from '@/ui/useLeaveCheck';
import { useToday } from '@/ui/useNow';

const MOST_HOURS = 9999;
const kinds = Object.keys(t.leave.kinds) as TimeOff[];
type Draft = {
  row: NewRow<'leave_booking'> & { kind: TimeOff };
  /** Null until somebody types their own, and then it stays as they typed it. */
  hours: string | null;
};

export default function TimeOffScreen() {
  const params = useLocalSearchParams<{
    id: string;
    job?: string;
    kind?: TimeOff;
    start?: string;
    end?: string;
  }>();
  const { store, actions } = useCalendar();
  const today = useToday();
  const looks = useLooks();
  const isNew = params.id === 'new';
  const [first] = useState((): Draft | null => {
    if (!isNew) {
      const row = store.get('leave_booking', params.id);
      if (!row) return null;
      const job = store.get('job', row.jobId)!;
      const worked = shiftsToTakeOff(store, row).reduce((n, s) => n + plannedMinutes(job, s), 0);
      return { row, hours: worked === row.minutes ? null : hoursToType(row.minutes) };
    }
    if (!params.job) return null;
    const startDate = params.start ?? today;
    return {
      row: {
        ...{ id: actions.newId(), jobId: params.job, kind: params.kind ?? 'annual' },
        ...{ startDate, endDate: params.end ?? startDate, minutes: 0, note: null },
      },
      hours: null,
    };
  });
  const [draft, setDraft] = useState(first);
  const leave = useLeaveCheck(JSON.stringify(draft) !== JSON.stringify(first));
  const row = draft?.row;
  const job = useLive((each) => (row ? each.get('job', row.jobId) : undefined), [row?.jobId]);
  const datesOk = !!row && row.endDate >= row.startDate;
  const covered = useLive((each) => (row && datesOk ? shiftsToTakeOff(each, row) : []), [row]);
  const year = job && row ? leaveYearOn(job, row.startDate) : null;
  const balance = useLive(
    (each) => (job && year ? readLeaveYear(each, { job, year, today }).balance : null),
    [job, year?.start, today],
  );
  const others = useLive(
    (each) =>
      row && datesOk
        ? each
            .timeOff(row.startDate, row.endDate)
            .filter(({ id, jobId }) => id !== row.id && jobId === row.jobId)
        : [],
    [row],
  );
  if (!draft || !row || !job) {
    return (
      <Screen>
        <Body>{t.edit.gone}</Body>
      </Screen>
    );
  }

  const change = (part: Partial<Draft['row']>) => setDraft({ ...draft, row: { ...row, ...part } });
  const workedOut = covered.reduce((total, shift) => total + plannedMinutes(job, shift), 0);
  const noHours = covered.filter((shift) => plannedMinutes(job, shift) === 0).length;
  const minutes = draft.hours === null ? workedOut : parseHours(draft.hours, MOST_HOURS);
  const before = !isNew && first?.row.kind === 'annual' ? first.row.minutes : 0;
  const remaining =
    balance && row.kind === 'annual' && minutes !== null
      ? balance.remaining + before - minutes
      : null;
  // Two bookings on one day would count the same shift twice.
  const ready = datesOk && minutes !== null && others.length === 0;

  return (
    <Screen
      footer={
        <>
          {isNew ? null : (
            <Button
              kind="danger"
              icon="bin"
              label={t.edit.remove}
              accessibilityLabel={t.leave.cancelBooking}
              onPress={() =>
                confirm(t.leave.cancelTitle, t.leave.cancelDetail, t.edit.remove, () => {
                  leave();
                  cancelTimeOff(store, row.id);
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
              if (minutes === null) return;
              leave();
              saveTimeOff(store, { ...row, minutes, note: row.note?.trim() || null });
              router.back();
            }}
          />
        </>
      }
    >
      <Stack.Screen options={{ title: isNew ? t.leave.bookTitle : t.leave.editTitle }} />
      <Choices
        label={t.leave.kind}
        value={row.kind}
        onChange={(kind) => change({ kind })}
        options={kinds.map((value) => ({ value, label: t.leave.kinds[value] }))}
      />
      <DateField
        label={t.leave.first}
        value={row.startDate}
        onChange={(startDate) =>
          // Moving the start keeps the length until the end has been chosen.
          change({
            startDate,
            endDate:
              isNew && dayNumber(row.endDate) <= dayNumber(startDate) ? startDate : row.endDate,
          })
        }
      />
      <DateField
        label={t.leave.last}
        value={row.endDate}
        onChange={(endDate) => change({ endDate })}
      />
      {datesOk ? null : <Notice>{t.leave.badDates}</Notice>}
      {others.length > 0 ? <Notice>{t.leave.overlaps}</Notice> : null}

      {datesOk ? (
        <Card>
          <Body>{t.leave.covers(covered.length, workedOut)}</Body>
          {covered.slice(0, 7).map((shift) => (
            <ShiftRow key={shift.id} withDate shift={shift} looks={looks} />
          ))}
          {covered.length > 0 ? <Body soft>{t.leave.coversHelp}</Body> : null}
          {noHours > 0 ? <Body>{t.leave.unpaidShifts(noHours)}</Body> : null}
        </Card>
      ) : null}
      <Field
        label={row.kind === 'sick' ? t.leave.hoursSick : t.leave.hours}
        help={t.leave.hoursHelp}
        value={draft.hours ?? hoursToType(workedOut)}
        keyboardType="decimal-pad"
        maxLength={7}
        onChangeText={(hours) => setDraft({ ...draft, hours })}
      />
      {minutes === null ? <Notice>{t.leave.badHours}</Notice> : null}
      {draft.hours !== null && minutes !== workedOut ? (
        <Button
          kind="quiet"
          label={t.leave.useWorkedOut(workedOut)}
          onPress={() => setDraft({ ...draft, hours: null })}
        />
      ) : null}
      {remaining === null ? null : remaining < 0 ? (
        <Notice>{t.leave.remains(remaining)}</Notice>
      ) : (
        <Text kind="strong">{t.leave.remains(remaining)}</Text>
      )}
      {row.kind === 'annual' ? null : <Body soft>{t.leave.onlyAnnual}</Body>}
      <NotesField value={row.note ?? ''} onChangeText={(note) => change({ note })} />
    </Screen>
  );
}
