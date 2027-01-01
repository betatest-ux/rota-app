import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { type SegmentInput, clockQuestions, resolveDuty } from '@/domain/shifts/duty';
import { t } from '@/i18n/en-GB';

import { Button } from './Button';
import { Card, Notice } from './Card';
import { Choices, Field, SwitchRow } from './Field';
import { Text } from './Text';
import { space } from './theme';
import { TimeField } from './TimeField';

const ANY_DAY = '2026-01-05';
/** The whole length, or null if the times cannot be right. `date` is null for a shift type. */
export function lengthOf(segments: SegmentInput[], date: string | null): number | null {
  try {
    const duty = { id: '', jobId: '', date: date ?? ANY_DAY, segments };
    return resolveDuty(duty).segments.reduce((total, part) => total + part.minutes, 0);
  } catch {
    return null;
  }
}
const kindChoices = (Object.keys(t.kinds) as SegmentInput['kind'][]).map((value) => ({
  ...{ value, label: t.kinds[value] },
}));
const numberOrNone = (text: string) => {
  const digits = text.replace(/\D/g, '').slice(0, 4);
  return digits === '' ? undefined : Number(digits);
};

/** The times of a shift: one part, or several for a split shift or a sleep-in duty. */
export function PartsEditor(props: {
  segments: SegmentInput[];
  date: string | null;
  title?: string;
  onChange: (segments: SegmentInput[]) => void;
}) {
  const { segments, date, onChange, title = t.edit.parts } = props;
  const [open, setOpen] = useState<number | null>(segments.length > 1 ? null : 0);
  const [details, setDetails] = useState(false);
  const change = (at: number, part: Partial<SegmentInput>) =>
    onChange(segments.map((each, i) => (i === at ? { ...each, ...part } : each)));
  const total = lengthOf(segments, date);
  const questions =
    date && total !== null ? clockQuestions({ id: '', jobId: '', date, segments }) : [];
  const many = segments.length > 1;

  return (
    <Card title={title}>
      {segments.map((part, i) => {
        const minutes = (field: 'unpaidBreakMinutes' | 'paidBreakMinutes' | 'activeMinutes') => ({
          value: part[field] === undefined ? '' : String(part[field]),
          onChangeText: (text: string) => change(i, { [field]: numberOrNone(text) }),
          keyboardType: 'number-pad' as const,
        });
        const onCall = part.kind === 'on_call_home' || part.kind === 'on_call_site';
        const asked = questions.filter((question) => question.part === i);
        const expanded = open === i;
        return (
          <View key={i} style={styles.part}>
            {many ? (
              <Text kind="strong">{`${t.edit.part(i + 1)}: ${t.kinds[part.kind]}`}</Text>
            ) : null}
            <View style={styles.times}>
              <TimeField
                label={t.edit.start}
                value={part.start}
                onChange={(start) => change(i, { start, startHour: undefined })}
              />
              <TimeField
                label={t.edit.end}
                value={part.end}
                onChange={(end) => change(i, { end, endHour: undefined })}
              />
            </View>
            {asked.map(({ edge, kind }) =>
              kind === 'skipped' ? (
                <Notice key={edge}>{t.edit.skipped(part[edge])}</Notice>
              ) : (
                <Choices
                  key={edge}
                  label={t.edit.repeated(part[edge])}
                  value={part[`${edge}Hour`] ?? 'earlier'}
                  options={[
                    { value: 'earlier', label: t.edit.earlierHour },
                    { value: 'later', label: t.edit.laterHour },
                  ]}
                  onChange={(hour) => change(i, { [`${edge}Hour`]: hour })}
                />
              ),
            )}
            {expanded && details ? (
              <>
                <Choices
                  label={t.edit.partKind}
                  options={kindChoices}
                  value={part.kind}
                  onChange={(kind) => change(i, { kind })}
                />
                <Field label={t.edit.unpaidBreak} {...minutes('unpaidBreakMinutes')} />
                <Field label={t.edit.paidBreak} {...minutes('paidBreakMinutes')} />
                {part.kind === 'sleep_in' || onCall ? (
                  <Field
                    label={onCall ? t.edit.activeOnCall : t.edit.activeSleepIn}
                    {...minutes('activeMinutes')}
                  />
                ) : null}
                <SwitchRow
                  label={t.edit.unpaid}
                  value={part.paid !== false}
                  onChange={(paid) => change(i, { paid: paid ? undefined : false })}
                />
              </>
            ) : null}
            <View style={styles.times}>
              <Button
                kind="quiet"
                icon={expanded && details ? 'up' : 'down'}
                label={t.edit.moreTimes}
                accessibilityLabel={many ? `${t.edit.moreTimes}, ${t.edit.part(i + 1)}` : undefined}
                onPress={() => {
                  setDetails(!(expanded && details));
                  setOpen(i);
                }}
              />
              {many ? (
                <Button
                  kind="quiet"
                  icon="bin"
                  label={t.edit.remove}
                  accessibilityLabel={t.edit.removePart(i + 1)}
                  onPress={() => onChange(segments.filter((_, at) => at !== i))}
                />
              ) : null}
            </View>
          </View>
        );
      })}
      {total === null ? (
        <Notice>{t.edit.badTimes}</Notice>
      ) : (
        <Text soft>{t.edit.lasts(total)}</Text>
      )}
      <Button
        kind="secondary"
        icon="add"
        label={t.edit.addPart}
        onPress={() => {
          const { end } = segments.at(-1)!;
          const hour = (Number(end.slice(0, 2)) + 4) % 24;
          const next = `${String(hour).padStart(2, '0')}${end.slice(2)}`;
          onChange([...segments, { kind: 'work', start: end, end: next }]);
        }}
      />
      <Text kind="small" soft>
        {t.edit.partsHelp}
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  part: { gap: space.s },
  times: { flexDirection: 'row', flexWrap: 'wrap', gap: space.m },
});
