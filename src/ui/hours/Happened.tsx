import { useState } from 'react';

import type { NewRow } from '@/db/store';
import { type Happened as Entered, readHappened, whatHappened } from '@/domain/hours/actual';
import type { Duty, SegmentInput } from '@/domain/shifts/duty';
import { t } from '@/i18n/en-GB';
import { Button } from '@/ui/Button';
import { Body, Card } from '@/ui/Card';
import { Choices, Field, SwitchRow } from '@/ui/Field';
import { PartsEditor } from '@/ui/PartsEditor';

const lateChoices = [0, 15, 30, 45, 60];
type Actual = { actualSegments: SegmentInput[] | null; actualReason: string | null };

/** What was different from the plan, in as few taps as possible. */
export function Happened(props: {
  row: NewRow<'shift'>;
  onChange: (actual: Partial<Actual>) => void;
}) {
  const { row, onChange } = props;
  const duty: Duty = { id: row.id, jobId: row.jobId, date: row.date, segments: row.segments };
  const actual = row.actualSegments ?? null;
  const entered = readHappened(duty, actual);
  // Once somebody has asked to type the times, they stay open.
  const [typing, setTyping] = useState(entered === null);

  const backToPlan = () => {
    setTyping(false);
    onChange({ actualSegments: null, actualReason: null });
  };
  const enter = (more: Entered) => {
    const happened = { ...entered, ...more };
    const planned = !happened.lateMinutes && !happened.missedBreak && !happened.activeMinutes;
    if (planned) backToPlan();
    else onChange({ actualSegments: whatHappened(duty, happened) });
  };
  const resting = row.segments.find(({ kind }) => kind === 'sleep_in' || kind === 'on_call_home');
  const onlyResting = row.segments.every(
    ({ kind }) => kind === 'sleep_in' || kind === 'on_call_home',
  );
  const late = entered?.lateMinutes ?? 0;
  const reason = actual ? (
    <Field
      label={t.happened.reason}
      help={`${t.happened.reasonExample} ${t.edit.confidential}`}
      value={row.actualReason ?? ''}
      maxLength={200}
      onChangeText={(text) => onChange({ actualReason: text === '' ? null : text })}
    />
  ) : null;

  if (typing || entered === null) {
    return (
      <>
        <PartsEditor
          title={t.happened.title}
          segments={actual ?? row.segments}
          date={row.date}
          onChange={(actualSegments) => onChange({ actualSegments })}
        />
        <Body soft>{t.happened.planned(t.dates.shiftTimes(row.segments))}</Body>
        {reason}
        <Button kind="secondary" label={t.happened.backToPlan} onPress={backToPlan} />
      </>
    );
  }
  return (
    <Card title={t.happened.title}>
      <Body soft>{t.happened.help}</Body>
      <Choices
        label={t.happened.late}
        value={late}
        options={[...new Set([...lateChoices, late])]
          .sort((a, b) => a - b)
          .map((value) => ({ value, label: t.happened.lateBy(value) }))}
        onChange={(lateMinutes) => enter({ lateMinutes })}
      />
      {onlyResting ? null : (
        <SwitchRow
          label={t.happened.missedBreak}
          value={entered.missedBreak ?? false}
          onChange={(missedBreak) => enter({ missedBreak })}
        />
      )}
      {resting ? (
        <Field
          label={resting.kind === 'sleep_in' ? t.happened.woken : t.happened.calledOut}
          value={entered.activeMinutes ? String(entered.activeMinutes) : ''}
          keyboardType="number-pad"
          maxLength={3}
          onChangeText={(text) => enter({ activeMinutes: Number(text.replace(/\D/g, '')) })}
        />
      ) : null}
      {reason}
      <Button
        kind="quiet"
        icon="edit"
        label={t.happened.other}
        onPress={() => {
          setTyping(true);
          onChange({ actualSegments: actual ?? row.segments });
        }}
      />
    </Card>
  );
}
