import { type ReactNode, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import type { ShiftStatus } from '@/db/schema';
import type { Row } from '@/db/store';
import { t } from '@/i18n/en-GB';
import { Button } from '@/ui/Button';
import { LinkRow } from '@/ui/Card';
import { Choices } from '@/ui/Field';
import { Icon } from '@/ui/Icon';
import { Sheet } from '@/ui/Sheet';
import { ShiftMark, lookOf } from '@/ui/ShiftMark';
import { BarText, Text } from '@/ui/Text';
import { corner, minimumTarget, space, useTheme } from '@/ui/theme';

import type { Looks } from './useLooks';

/** At the bottom, where a thumb can reach. */
export function Bar({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={[styles.bar, { backgroundColor: theme.surface, borderColor: theme.line }]}>
      <BarText>{children}</BarText>
    </View>
  );
}

/** What a tap on a day will do. `null` clears the day. */
export type Brush = { type: Row<'shift_type'> | null; jobId: string };

export function PaintBar(props: {
  brush: Brush;
  looks: Looks;
  onBrush: (brush: Brush) => void;
  onDone: () => void;
}) {
  const theme = useTheme();
  const { brush, looks, onBrush, onDone } = props;
  const { jobs, types } = looks;
  const usable = types.filter(
    (type) => !type.hidden && (type.jobId === null || type.jobId === brush.jobId),
  );
  const help = !brush.type
    ? t.calendar.rubberHelp
    : brush.type.status === 'planned'
      ? t.calendar.paintHelp(brush.type.name)
      : t.calendar.paintLeaveHelp(brush.type.name);
  const option = (
    key: string,
    checked: boolean,
    label: string,
    mark: ReactNode,
    type: Brush['type'],
  ) => (
    <Pressable
      key={key}
      accessibilityRole="radio"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      onPress={() => onBrush({ ...brush, type })}
      style={[
        styles.option,
        {
          borderColor: checked ? theme.primary : 'transparent',
          backgroundColor: checked ? theme.tint : 'transparent',
        },
      ]}
    >
      {mark}
      <Text kind="small" numberOfLines={2} style={styles.optionName}>
        {label}
      </Text>
    </Pressable>
  );
  return (
    <Bar>
      {jobs.length > 1 ? (
        <Choices
          label={t.calendar.paintJob}
          hideLabel
          options={jobs.map(({ id, name }) => ({ value: id, label: name }))}
          value={brush.jobId}
          onChange={(jobId) =>
            onBrush({
              jobId,
              type: brush.type && (brush.type.jobId ?? jobId) === jobId ? brush.type : null,
            })
          }
        />
      ) : null}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        accessibilityRole="radiogroup"
        accessibilityLabel={t.calendar.shiftTypes}
        contentContainerStyle={styles.options}
      >
        {usable.map((type) =>
          option(
            type.id,
            brush.type?.id === type.id,
            type.name,
            <ShiftMark look={lookOf(type, undefined)} status={type.status} />,
            type,
          ),
        )}
        {option(
          'rubber',
          brush.type === null,
          t.calendar.rubber,
          <View style={styles.rubber}>
            <Icon name="rubber" color={theme.text} />
          </View>,
          null,
        )}
      </ScrollView>
      <View style={styles.row}>
        <Text kind="small" soft style={styles.grow} accessibilityLiveRegion="polite">
          {help}
        </Text>
        <Button icon="check" label={t.calendar.done} onPress={onDone} />
      </View>
    </Bar>
  );
}

const markable: ShiftStatus[] = ['planned', 'worked', 'swapped', 'cancelled', 'sick', 'leave'];

export function SelectBar(props: {
  count: number;
  /** There is nothing to change on empty days. */
  hasShifts: boolean;
  looks: Looks;
  onWeek: () => void;
  onCopy: () => void;
  onClear: () => void;
  onType: (type: Row<'shift_type'>) => void;
  onStatus: (status: ShiftStatus) => void;
  onDone: () => void;
}) {
  const { count, hasShifts, looks, onType, onStatus } = props;
  const [sheet, setSheet] = useState<'type' | 'status' | null>(null);
  const close = () => setSheet(null);
  return (
    <Bar>
      <View style={styles.row}>
        <Text kind="strong" style={styles.grow} accessibilityLiveRegion="polite">
          {t.calendar.selected(count)}
        </Text>
        <Button kind="quiet" label={t.calendar.selectWeek} onPress={props.onWeek} />
        <Button label={t.calendar.done} onPress={props.onDone} />
      </View>
      <View style={[styles.row, styles.wrap]}>
        {(
          [
            ['copy', t.calendar.copy, props.onCopy],
            ['edit', t.calendar.change, () => setSheet('type')],
            ['check', t.calendar.mark, () => setSheet('status')],
            ['bin', t.calendar.clear, props.onClear],
          ] as const
        ).map(([icon, label, onPress]) => (
          <Button key={icon} kind="secondary" disabled={!hasShifts} {...{ icon, label, onPress }} />
        ))}
      </View>
      {sheet === 'type' ? (
        <Sheet title={t.calendar.change} onClose={close}>
          {looks.types
            .filter((type) => !type.hidden)
            .map((type) => (
              <LinkRow
                key={type.id}
                label={type.name}
                detail={t.dates.shiftTimes(type.segments)}
                mark={<ShiftMark look={lookOf(type, undefined)} status={type.status} />}
                onPress={() => {
                  onType(type);
                  close();
                }}
              />
            ))}
        </Sheet>
      ) : null}
      {sheet === 'status' ? (
        <Sheet title={t.calendar.mark} onClose={close}>
          {markable.map((status) => (
            <LinkRow
              key={status}
              label={t.statuses[status]}
              onPress={() => {
                onStatus(status);
                close();
              }}
            />
          ))}
        </Sheet>
      ) : null}
    </Bar>
  );
}

const styles = StyleSheet.create({
  bar: { borderTopWidth: 1, padding: space.s, gap: space.s },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  wrap: { flexWrap: 'wrap' },
  grow: { flex: 1, minWidth: 90 },
  options: { gap: space.xs },
  option: {
    width: 96,
    minHeight: minimumTarget + 32,
    borderWidth: 2,
    borderRadius: corner.m,
    padding: space.xs,
    alignItems: 'center',
    gap: 2,
  },
  optionName: { textAlign: 'center', lineHeight: 17 },
  rubber: { height: 40, justifyContent: 'center' },
});
