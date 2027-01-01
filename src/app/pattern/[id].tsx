import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useDeferredValue, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { dateOf, dayNumber, weekStart, weekdayOf } from '@/domain/calendar/grid';
import {
  type Build,
  type TemplateId,
  build as startFrom,
  countInWeeks,
  move,
  position,
  resize,
  setFrom,
} from '@/domain/patterns/builder';
import { averageWeeklyMinutes } from '@/domain/patterns/pattern';
import { t } from '@/i18n/en-GB';
import { templateNames } from '@/i18n/en-GB/patterns';
import { useCalendar, useLive } from '@/services/calendar/CalendarProvider';
import type { PatternDraft } from '@/services/calendar/patterns';
import { Button, IconButton } from '@/ui/Button';
import { Body, Card, LinkRow } from '@/ui/Card';
import { Choices, Field } from '@/ui/Field';
import { lengthOf } from '@/ui/PartsEditor';
import { Screen } from '@/ui/Screen';
import { Sheet } from '@/ui/Sheet';
import { ShiftStrip } from '@/ui/ShiftStrip';
import { Text } from '@/ui/Text';
import { DateField } from '@/ui/TimeField';
import { useLooks } from '@/ui/calendar/useLooks';
import { confirm } from '@/ui/confirm';
import { CycleEditor } from '@/ui/patterns/CycleEditor';
import { PatternPreview, changeWords } from '@/ui/patterns/PatternPreview';
import { space } from '@/ui/theme';
import { useLeaveCheck } from '@/ui/useLeaveCheck';
import { useToday } from '@/ui/useNow';

const tomorrow = (today: string) => dateOf(dayNumber(today) + 1);

export default function PatternScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { store, patterns } = useCalendar();
  const today = useToday();
  const looks = useLooks();
  const firstWeekday = useLive((s) => s.setting('weekStart', 0));
  const isNew = id === 'new';

  const [first] = useState(() => {
    const jobId = looks.jobs[0]!.id;
    if (isNew) return { jobId, name: '', build: null as Build | null };
    const pattern = store.get('pattern', id);
    if (!pattern) return null;
    // The newest version that is not the end of it. Somebody may be starting it again.
    const latest = store.patternVersions(id).findLast(({ cycle }) => cycle.length > 0);
    const from = tomorrow(today);
    const cycle = latest?.cycle ?? [null];
    const anchor = latest?.anchor ?? from;
    const weeks = cycle.length % 7 === 0 && weekdayOf(dayNumber(anchor)) === 0;
    return { jobId: pattern.jobId, name: pattern.name, build: { cycle, anchor, from, weeks } };
  });
  const [jobId, setJobId] = useState(first?.jobId ?? '');
  const [name, setName] = useState(first?.name ?? '');
  const [build, setBuild] = useState(first?.build ?? null);
  const usable = looks.types.filter(
    (type) => type.status === 'planned' && !type.hidden && (type.jobId ?? jobId) === jobId,
  );
  const [brush, setBrush] = useState(usable[0]?.id ?? null);
  const [stopping, setStopping] = useState(false);
  const changed = JSON.stringify([jobId, name, build]);
  const leave = useLeaveCheck(
    changed !== JSON.stringify([first?.jobId ?? '', first?.name ?? '', first?.build ?? null]),
  );

  // Tapping days stays quick on a slow phone. The preview catches up a moment later.
  const shown = useDeferredValue(build);
  const draftOf = (from: Build): PatternDraft => ({
    ...{ patternId: isNew ? null : id, jobId, name },
    ...{ cycle: from.cycle, anchor: from.anchor, from: from.from },
  });
  const preview = useLive(
    () => (shown && shown.cycle.some(Boolean) ? patterns.preview(draftOf(shown)) : null),
    [shown, jobId],
  );
  const average = useMemo(() => {
    if (!build) return 0;
    const lengths = new Map(looks.types.map((type) => [type.id, lengthOf(type.segments, null)]));
    const total = build.cycle.reduce((sum, type) => sum + (lengths.get(type ?? '') ?? 0), 0);
    return averageWeeklyMinutes({
      ...{ workDays: 1, cycleDays: build.cycle.length, minutesPerShift: total },
    });
  }, [build, looks.types]);

  if (!first) {
    return (
      <Screen>
        <Body>{t.edit.gone}</Body>
      </Screen>
    );
  }

  if (!build) {
    const start = (template: TemplateId) => {
      setBuild(startFrom(template, brush ?? '', today));
      setName(templateNames[template].name);
    };
    return (
      <Screen>
        <Stack.Screen options={{ title: t.patterns.add }} />
        {looks.jobs.length > 1 ? (
          <Choices
            label={t.edit.job}
            value={jobId}
            onChange={setJobId}
            options={looks.jobs.map((job) => ({ value: job.id, label: job.name }))}
          />
        ) : null}
        <Card title={t.patterns.startWith}>
          <Body soft>{t.patterns.startWithHelp}</Body>
          {(Object.keys(templateNames) as TemplateId[]).map((template) => (
            <LinkRow
              key={template}
              label={templateNames[template].name}
              detail={templateNames[template].detail}
              onPress={() => start(template)}
            />
          ))}
          <LinkRow
            label={t.patterns.own}
            detail={t.patterns.ownDetail}
            onPress={() =>
              setBuild({ cycle: Array(7).fill(null), weeks: false, anchor: today, from: today })
            }
          />
        </Card>
      </Screen>
    );
  }

  const unit = build.weeks ? 'weeks' : 'days';
  const place = position(build);
  const placeDate = build.weeks ? dateOf(weekStart(dayNumber(build.from), 0)) : build.from;
  const at = t.patterns.at[unit](place.at + 1, place.of);
  const empty = !build.cycle.some((type) => looks.types.some((each) => each.id === type));
  const save = () => {
    leave();
    patterns.apply({
      ...draftOf(build),
      name: name.trim() || t.patterns.repeats(build.cycle.length),
    });
    router.back();
  };

  return (
    <Screen
      footer={
        <Button
          grow
          label={isNew ? t.patterns.saveNew : t.patterns.save}
          disabled={empty}
          onPress={save}
        />
      }
    >
      <Stack.Screen options={{ title: isNew ? t.patterns.add : t.patterns.edit }} />
      <Card title={t.patterns.builder}>
        <Body soft>{t.patterns.builderHelp}</Body>
        <ShiftStrip
          label={t.patterns.brush}
          types={usable}
          value={brush}
          onChange={(type) => setBrush(type?.id ?? null)}
          none={t.patterns.dayOff}
        />
        <CycleEditor
          cycle={build.cycle}
          weeks={build.weeks}
          types={looks.types}
          onDay={(index) => {
            const cycle = build.cycle.map((type, i) =>
              i === index ? (type === brush ? null : brush) : type,
            );
            setBuild({ ...build, cycle });
          }}
        />
        <View style={styles.row}>
          <Button
            kind="secondary"
            icon="add"
            label={t.patterns.longer[unit]}
            onPress={() => setBuild(resize(build, 1))}
          />
          <Button
            kind="secondary"
            icon="minus"
            label={t.patterns.shorter[unit]}
            disabled={place.of === 1}
            onPress={() => setBuild(resize(build, -1))}
          />
        </View>
        <Choices
          label={t.patterns.countIn}
          value={unit}
          onChange={(next) => setBuild(countInWeeks(build, next === 'weeks'))}
          options={(['days', 'weeks'] as const).map((value) => ({
            ...{ value, label: t.patterns.countOptions[value] },
          }))}
        />
        <Body>{empty ? t.patterns.empty : t.patterns.average(average)}</Body>
      </Card>

      <Card title={t.patterns.when}>
        <DateField
          label={isNew ? t.patterns.from : t.patterns.changeFrom}
          value={build.from}
          onChange={(from) =>
            // A change to a pattern keeps its place in real life. A new one keeps the chosen place.
            setBuild(isNew ? setFrom(build, from) : { ...build, from: from < today ? today : from })
          }
        />
        <Text kind="label">{t.patterns.place[unit](placeDate)}</Text>
        <View style={styles.row}>
          <IconButton
            icon="left"
            label={t.patterns.earlier}
            onPress={() => setBuild(move(build, -1))}
          />
          <Text kind="strong" accessibilityLiveRegion="polite" style={styles.place}>
            {at}
          </Text>
          <IconButton
            icon="right"
            label={t.patterns.later}
            onPress={() => setBuild(move(build, 1))}
          />
        </View>
      </Card>

      {preview ? <PatternPreview {...{ preview, looks, firstWeekday, isNew }} /> : null}

      <Field label={t.patterns.name} value={name} onChangeText={setName} maxLength={60} />

      {isNew ? null : (
        <View style={styles.row}>
          <Button kind="secondary" label={t.patterns.stop} onPress={() => setStopping(true)} />
          <Button
            kind="danger"
            icon="bin"
            label={t.patterns.remove}
            onPress={() =>
              confirm(t.patterns.removeTitle, t.patterns.removeDetail, t.patterns.remove, () => {
                leave();
                patterns.remove(id);
                router.back();
              })
            }
          />
        </View>
      )}
      {stopping ? (
        <StopSheet
          id={id}
          onClose={() => setStopping(false)}
          onStop={(from) => {
            leave();
            patterns.stop(id, from);
            router.back();
          }}
        />
      ) : null}
    </Screen>
  );
}

function StopSheet(props: { id: string; onClose: () => void; onStop: (from: string) => void }) {
  const { patterns } = useCalendar();
  const today = useToday();
  const [from, setFromDate] = useState(tomorrow(today));
  const preview = useLive(() => patterns.previewStop(props.id, from), [props.id, from]);
  return (
    <Sheet title={t.patterns.stop} onClose={props.onClose}>
      <DateField
        label={t.patterns.stopFrom}
        value={from}
        onChange={(date) => setFromDate(date < today ? today : date)}
      />
      <Body soft>{t.patterns.stopHelp}</Body>
      {changeWords(preview).map((line) => (
        <Body key={line}>{line}</Body>
      ))}
      <Button kind="danger" label={t.patterns.stop} onPress={() => props.onStop(from)} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.s },
  place: { minWidth: 110, textAlign: 'center' },
});
