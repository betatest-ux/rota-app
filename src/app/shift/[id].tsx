import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import type { ShiftStatus } from '@/db/schema';
import type { NewRow } from '@/db/store';
import { dateOf, dayNumber } from '@/domain/calendar/grid';
import { findClashes } from '@/domain/shifts/duty';
import { t } from '@/i18n/en-GB';
import { useCalendar } from '@/services/calendar/CalendarProvider';
import { isOn } from '@/services/calendar/days';
import { Button } from '@/ui/Button';
import { Body, Notice } from '@/ui/Card';
import { Choices, NotesField } from '@/ui/Field';
import { PartsEditor, lengthOf } from '@/ui/PartsEditor';
import { type Picture, Pictures } from '@/ui/Pictures';
import { Screen } from '@/ui/Screen';
import { ShiftMark, lookOf } from '@/ui/ShiftMark';
import { DateField } from '@/ui/TimeField';
import { describe, useLooks } from '@/ui/calendar/useLooks';
import { useLeaveCheck } from '@/ui/useLeaveCheck';
import { useToday } from '@/ui/useNow';

const ANY = { start: '09:00', end: '17:00' };

export default function ShiftScreen() {
  const { id, date } = useLocalSearchParams<{ id: string; date?: string }>();
  const { store, actions } = useCalendar();
  const today = useToday();
  const looks = useLooks();
  const isNew = id === 'new';

  const [first] = useState((): { row: NewRow<'shift'>; pictures: Picture[] } | null => {
    if (!isNew) {
      const row = store.get('shift', id);
      return row ? { row, pictures: store.pictures(id) } : null;
    }
    const job = looks.jobs[0]!;
    const type = looks.types.find(
      (each) => !each.hidden && (each.jobId === null || each.jobId === job.id),
    );
    const row: NewRow<'shift'> = {
      ...{ id: actions.newId(), jobId: job.id, date: date ?? today },
      ...{ shiftTypeId: type?.id ?? null, status: type?.status ?? 'planned', origin: 'manual' },
      ...{ segments: type?.segments ?? [{ kind: 'work', ...ANY }], userEdited: true },
    };
    return { row, pictures: [] };
  });
  const [draft, setDraft] = useState(first);
  const leave = useLeaveCheck(!isNew && JSON.stringify(draft) !== JSON.stringify(first));
  if (!draft) {
    return (
      <Screen>
        <Body>{t.edit.gone}</Body>
      </Screen>
    );
  }

  const { row, pictures } = draft;
  const change = (part: Partial<NewRow<'shift'>>) =>
    setDraft({ pictures, row: { ...row, ...part } });
  const fits = lengthOf(row.segments, row.date) !== null;
  const around = store
    .shiftsBetween(dateOf(dayNumber(row.date) - 3), dateOf(dayNumber(row.date) + 3))
    .filter((shift) => shift.id !== row.id && isOn(shift.status));
  const clashes =
    fits && isOn(row.status)
      ? findClashes([row, ...around]).flatMap(({ first: a, second: b }) =>
          a === row.id ? [b] : b === row.id ? [a] : [],
        )
      : [];
  const usable = looks.types.filter(
    (type) =>
      type.id === row.shiftTypeId ||
      (!type.hidden && (type.jobId === null || type.jobId === row.jobId)),
  );

  return (
    <Screen
      footer={
        <>
          {isNew ? null : (
            <Button
              kind="danger"
              icon="bin"
              label={t.edit.remove}
              onPress={() => {
                leave();
                const saved = store.get('shift', row.id);
                if (saved) actions.remove(saved);
                router.back();
              }}
            />
          )}
          <Button
            grow
            label={t.edit.save}
            disabled={!fits}
            onPress={() => {
              leave();
              actions.saveShift(row, pictures);
              router.back();
            }}
          />
        </>
      }
    >
      <Stack.Screen options={{ title: isNew ? t.edit.newShift : t.edit.shift }} />
      {looks.jobs.length > 1 ? (
        <Choices
          label={t.edit.job}
          value={row.jobId}
          options={looks.jobs.map((job) => ({ value: job.id, label: job.name }))}
          onChange={(jobId) => change({ jobId })}
        />
      ) : null}
      <Choices
        label={t.edit.type}
        value={row.shiftTypeId ?? null}
        options={usable.map((type) => ({
          ...{ value: type.id, label: type.name },
          mark: <ShiftMark look={lookOf(type, undefined)} status={type.status} />,
        }))}
        onChange={(shiftTypeId) => {
          const type = usable.find((each) => each.id === shiftTypeId)!;
          change({ shiftTypeId, segments: type.segments, status: type.status });
        }}
      />
      <DateField label={t.edit.date} value={row.date} onChange={(next) => change({ date: next })} />
      {clashes.length > 0 ? (
        <Notice>
          {t.calendar.clashes(
            around
              .filter((shift) => clashes.includes(shift.id))
              .map(
                (shift) =>
                  `${describe({ ...shift, note: null }, looks, false)} (${t.dates.shortDay(shift.date)})`,
              ),
          )}
        </Notice>
      ) : null}
      <PartsEditor
        key={row.shiftTypeId}
        segments={row.segments}
        date={row.date}
        onChange={(segments) => change({ segments })}
      />
      <Choices
        label={t.edit.status}
        value={row.status}
        options={(Object.keys(t.statuses) as ShiftStatus[]).map((value) => ({
          ...{ value, label: t.statuses[value] },
        }))}
        onChange={(status) => change({ status })}
      />
      <NotesField
        value={row.note ?? ''}
        onChangeText={(note) => change({ note: note === '' ? null : note })}
      />
      <Pictures
        pictures={pictures}
        newId={actions.newId}
        onChange={(next) => setDraft({ row, pictures: next })}
      />
    </Screen>
  );
}
