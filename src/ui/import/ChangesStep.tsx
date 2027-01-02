import { useState } from 'react';
import { Image, StyleSheet } from 'react-native';

import { type Comparison, type RotaChange, movesIn } from '@/domain/import/changes';
import { t } from '@/i18n/en-GB';
import { useCalendar } from '@/services/calendar/CalendarProvider';
import { Button } from '@/ui/Button';
import { Body, Card, Notice } from '@/ui/Card';
import { CheckRow } from '@/ui/Field';
import { Screen } from '@/ui/Screen';
import { type Look, ShiftMark } from '@/ui/ShiftMark';
import { useLooks } from '@/ui/calendar/useLooks';
import { corner } from '@/ui/theme';

/** "What changed?" Each change is ticked or not, and nothing is saved before the button is used. */
export function ChangesStep(props: {
  jobId: string;
  comparison: Comparison;
  picture: string | null;
  skipped: number;
  onBack: () => void;
  onSave: (changes: RotaChange[]) => void;
}) {
  const { jobId, picture, skipped, onBack, onSave } = props;
  const { store } = useCalendar();
  const looks = useLooks();
  // Worked out once, so that the list cannot move under a thumb.
  const [{ changes, same, kept, unread }] = useState(props.comparison);
  const [ticked, setTicked] = useState(
    () =>
      new Set(
        changes.filter((change) => !change.edited && (change.kind !== 'remove' || change.sure)),
      ),
  );
  const [shifts] = useState(
    () =>
      new Map(
        changes.flatMap(({ shiftId }) => {
          const shift = shiftId ? store.get('shift', shiftId) : undefined;
          return shift ? [[shift.id, shift] as const] : [];
        }),
      ),
  );
  const [moves] = useState(() => movesIn(changes, [...shifts.values()]));

  const row = (change: RotaChange, i: number) => {
    const before = shifts.get(change.shiftId ?? '');
    const wanted = change.kind === 'remove' ? null : change.wanted;
    const old = before && looks.look(before);
    const look: Look = wanted?.newType
      ? { ...wanted.newType, code: wanted.newType.shortCode, icon: null }
      : wanted
        ? looks.look({ shiftTypeId: wanted.typeId, jobId })
        : old!;
    const moved = change.kind === 'remove' ? moves.get(change.shiftId) : undefined;
    const why =
      change.kind === 'add'
        ? change.shiftId
          ? t.importing.back
          : t.importing.add
        : change.kind === 'change'
          ? t.importing.change(
              `${old!.name}, ${t.dates.shiftTimes(before!.actualSegments ?? before!.segments)}`,
            )
          : moved
            ? t.importing.moved(moved)
            : change.sure
              ? t.importing.remove
              : t.importing.unsure;
    const status = wanted?.status ?? (change.kind === 'remove' ? 'cancelled' : 'planned');
    return (
      <CheckRow
        key={i}
        label={`${t.dates.shortDay(change.date)}: ${look.name}`}
        detail={`${t.dates.shiftTimes((wanted ?? before!).segments)} · ${why}${
          change.edited ? ` · ${t.importing.yours}` : ''
        }`}
        mark={<ShiftMark look={look} status={status} />}
        checked={ticked.has(change)}
        onChange={(on) => {
          const next = new Set(ticked);
          if (on) next.add(change);
          else next.delete(change);
          setTicked(next);
        }}
      />
    );
  };
  return (
    <Screen
      footer={
        <Button
          grow
          label={t.importing.save(ticked.size)}
          onPress={() => onSave(changes.filter((change) => ticked.has(change)))}
        />
      }
    >
      {unread.length > 0 ? <Notice>{t.importing.unread(unread)}</Notice> : null}
      {skipped > 0 ? <Notice>{t.importing.skipped(skipped)}</Notice> : null}
      {picture ? (
        <Image
          accessibilityLabel={t.importing.picture}
          source={{ uri: picture }}
          resizeMode="contain"
          style={styles.picture}
        />
      ) : null}
      <Card title={t.importing.changesTitle}>
        {changes.length === 0 && unread.length === 0 ? <Body>{t.importing.nothingNew}</Body> : null}
        {changes.length > 0 ? <Body soft>{t.importing.check}</Body> : null}
        {changes.map(row)}
        {same > 0 ? <Body soft>{t.importing.same(same)}</Body> : null}
        {kept.length > 0 ? <Body soft>{t.importing.kept(kept)}</Body> : null}
      </Card>
      <Button kind="quiet" label={t.setup.back} onPress={onBack} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  picture: { width: '100%', height: 260, borderRadius: corner.m },
});
