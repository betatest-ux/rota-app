import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { NewRow } from '@/db/store';
import { t } from '@/i18n/en-GB';
import { useCalendar } from '@/services/calendar/CalendarProvider';
import { Button } from '@/ui/Button';
import { Body, Card } from '@/ui/Card';
import { ColourPicker } from '@/ui/ColourPicker';
import { Choices, Field, SwitchRow } from '@/ui/Field';
import { IconPicker } from '@/ui/IconPicker';
import { PartsEditor, lengthOf } from '@/ui/PartsEditor';
import { Screen } from '@/ui/Screen';
import { ShiftMark } from '@/ui/ShiftMark';
import { Text } from '@/ui/Text';
import { confirm } from '@/ui/confirm';
import { space } from '@/ui/theme';
import { useLeaveCheck } from '@/ui/useLeaveCheck';

const ANY_JOB = '';

export default function ShiftTypeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { store, actions, patterns } = useCalendar();
  const isNew = id === 'new';
  const [jobs] = useState(() => store.jobs());
  const [first] = useState((): NewRow<'shift_type'> | null => {
    if (!isNew) return store.get('shift_type', id) ?? null;
    const last = Math.max(-1, ...store.shiftTypes().map((type) => type.position));
    return {
      ...{ id: actions.newId(), name: '', shortCode: '', colour: '#1c6dd0', icon: 'star' },
      ...{ segments: [{ kind: 'work', start: '09:00', end: '17:00' }], status: 'planned' },
      ...{ position: last + 1, hidden: false, jobId: null },
    };
  });
  const [row, setRow] = useState(first);
  const [followers] = useState(() => (isNew ? 0 : patterns.following(id)));
  const leave = useLeaveCheck(JSON.stringify(row) !== JSON.stringify(first));
  if (!row) {
    return (
      <Screen>
        <Body>{t.edit.gone}</Body>
      </Screen>
    );
  }
  const change = (part: Partial<NewRow<'shift_type'>>) => setRow({ ...row, ...part });
  const missing =
    row.name.trim() === ''
      ? t.edit.needsName
      : row.shortCode.trim() === ''
        ? t.edit.needsCode
        : null;
  const fits = lengthOf(row.segments, null) !== null;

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
                confirm(t.edit.removeTypeTitle, t.edit.removeTypeDetail, t.edit.remove, () => {
                  leave();
                  store.change('removeShiftType', () => store.remove('shift_type', row.id));
                  router.back();
                })
              }
            />
          )}
          <Button
            grow
            label={t.edit.save}
            disabled={missing !== null || !fits}
            onPress={() => {
              leave();
              patterns.saveType({
                ...{ ...row, name: row.name.trim(), shortCode: row.shortCode.trim() },
              });
              router.back();
            }}
          />
        </>
      }
    >
      <Stack.Screen options={{ title: isNew ? t.edit.newShiftType : t.edit.shiftType }} />
      <Card title={t.edit.preview}>
        <View style={styles.row}>
          <ShiftMark
            look={{ code: row.shortCode || '?', colour: row.colour, icon: row.icon ?? null }}
            status={row.status}
            size="large"
          />
          <View style={styles.grow}>
            <Text kind="strong">{row.name || t.calendar.shift}</Text>
            <Text kind="time">{t.dates.shiftTimes(row.segments)}</Text>
          </View>
        </View>
      </Card>
      <Field
        label={t.edit.name}
        value={row.name}
        onChangeText={(name) => change({ name })}
        maxLength={60}
      />
      <Field
        label={t.edit.code}
        help={t.edit.codeHelp}
        value={row.shortCode}
        onChangeText={(shortCode) => change({ shortCode })}
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={4}
      />
      {missing ? <Body soft>{missing}</Body> : null}
      <PartsEditor
        segments={row.segments}
        date={null}
        onChange={(segments) => change({ segments })}
      />
      {followers > 0 && JSON.stringify(row.segments) !== JSON.stringify(first?.segments) ? (
        <Body>{t.patterns.follow(followers)}</Body>
      ) : null}
      <ColourPicker value={row.colour} onChange={(colour) => change({ colour })} />
      <IconPicker value={row.icon ?? null} onChange={(icon) => change({ icon })} />
      <Choices
        label={t.edit.startsAs}
        value={row.status ?? 'planned'}
        onChange={(status) => change({ status })}
        options={(['planned', 'leave', 'sick'] as const).map((value) => ({
          ...{ value, label: t.edit.startsAsOptions[value] },
        }))}
      />
      {jobs.length > 1 ? (
        <Choices
          label={t.edit.forJob}
          value={row.jobId ?? ANY_JOB}
          onChange={(jobId) => change({ jobId: jobId === ANY_JOB ? null : jobId })}
          options={[
            { value: ANY_JOB, label: t.edit.anyJob },
            ...jobs.map((job) => ({ value: job.id, label: job.name })),
          ]}
        />
      ) : null}
      <SwitchRow
        label={t.edit.hidden}
        value={row.hidden}
        onChange={(hidden) => change({ hidden })}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.m },
  grow: { flex: 1 },
});
