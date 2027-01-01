import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { type Starter, type StarterId, starters } from '@/domain/calendar/starter';
import { t } from '@/i18n/en-GB';
import type { Nation } from '@/rules';
import { useCalendar } from '@/services/calendar/CalendarProvider';
import { Button, IconButton } from '@/ui/Button';
import { Body, Card } from '@/ui/Card';
import { CheckRow, Choices, Field } from '@/ui/Field';
import { Icon } from '@/ui/Icon';
import { Screen } from '@/ui/Screen';
import { ShiftMark } from '@/ui/ShiftMark';
import { Text } from '@/ui/Text';
import { TimeField } from '@/ui/TimeField';
import { space, useTheme } from '@/ui/theme';

/** What most people in residential care work. The rest are one tap away. */
const USUAL: StarterId[] = ['early', 'late', 'long_day', 'waking_night', 'sleep_in'];
const ALWAYS: StarterId[] = ['training', 'supervision', 'annual_leave', 'sick'];

/** Two short steps. Hours, pay and leave can all wait. */
export default function SetupScreen() {
  const theme = useTheme();
  const { store, actions } = useCalendar();
  const [step, setStep] = useState<'job' | 'shifts' | 'pattern'>('job');
  const [name, setName] = useState('');
  const [nation, setNation] = useState<Nation>('england');
  const [chosen, setChosen] = useState<ReadonlySet<StarterId>>(new Set([...USUAL, ...ALWAYS]));
  const [list, setList] = useState<Starter[]>(starters);
  const [changing, setChanging] = useState<StarterId | null>(null);

  const finish = (withPattern: boolean) => {
    // Not a step to undo, or one tap in the calendar would lead straight back here.
    store.quietly(() => {
      actions.addStarters(
        list.filter(({ id }) => chosen.has(id)),
        ({ id }) => t.starterNames[id],
      );
      store.save('job', {
        ...{ id: actions.newId(), name: name.trim(), colour: '#0f5257', nation },
        ...{ hours: 'fixed', payOptions: {}, position: 0 },
      });
    });
    router.replace('/');
    if (withPattern) router.push({ pathname: '/pattern/[id]', params: { id: 'new' } });
  };

  if (step === 'job') {
    return (
      <Screen
        top
        footer={
          <Button
            grow
            label={t.setup.next}
            disabled={name.trim() === ''}
            onPress={() => setStep('shifts')}
          />
        }
      >
        <View style={styles.brand}>
          <View style={[styles.badge, { backgroundColor: theme.primary }]}>
            <Icon name="month" size={34} color={theme.onPrimary} />
          </View>
          <View style={styles.grow}>
            <Text kind="title" maxFontSizeMultiplier={1.5}>
              {t.app.name}
            </Text>
            <Text kind="strong" color={theme.primary}>
              {t.app.tagline}
            </Text>
          </View>
        </View>
        <Body>{t.app.partOf}</Body>
        <Body soft>{t.setup.free}</Body>
        <Card title={t.setup.jobTitle}>
          <Field
            label={t.edit.jobName}
            help={t.edit.jobNameExample}
            value={name}
            onChangeText={setName}
            maxLength={80}
            autoCapitalize="words"
          />
          <Choices
            label={t.edit.nation}
            help={t.edit.nationHelp}
            value={nation}
            onChange={setNation}
            options={(Object.keys(t.nations) as Nation[]).map((value) => ({
              ...{ value, label: t.nations[value] },
            }))}
          />
        </Card>
        <Button
          kind="quiet"
          icon="backup"
          label={t.setup.haveBackup}
          onPress={() => router.push('/backup')}
        />
      </Screen>
    );
  }

  if (step === 'pattern') {
    return (
      <Screen
        key="pattern"
        top
        footer={<Button kind="quiet" label={t.setup.back} onPress={() => setStep('shifts')} />}
      >
        <Text kind="title">{t.setup.patternTitle}</Text>
        <Body>{t.setup.patternHelp}</Body>
        <Button icon="week" label={t.setup.patternYes} onPress={() => finish(true)} />
        <Button kind="secondary" label={t.setup.patternNo} onPress={() => finish(false)} />
        <Body soft>{t.setup.patternLater}</Body>
      </Screen>
    );
  }

  return (
    <Screen
      key="shifts" // Without this it opens as far down as the first page was scrolled.
      top
      footer={
        <>
          <Button kind="quiet" label={t.setup.back} onPress={() => setStep('job')} />
          <Button
            grow
            label={t.setup.next}
            disabled={chosen.size === 0}
            onPress={() => setStep('pattern')}
          />
        </>
      }
    >
      <Text kind="title">{t.setup.shiftsTitle}</Text>
      <Body soft>{t.setup.shiftsHelp}</Body>
      <Card>
        {list.map((starter) => {
          const { id, colour, icon, segments, status } = starter;
          const { name: label, code } = t.starterNames[id];
          const checked = chosen.has(id);
          const [part] = segments;
          const change = (times: { start?: string; end?: string }) =>
            setList((all) =>
              all.map((each) =>
                each.id === id ? { ...each, segments: [{ ...part!, ...times }] } : each,
              ),
            );
          return (
            <View key={id}>
              <View style={styles.row}>
                <View style={styles.grow}>
                  <CheckRow
                    label={label}
                    detail={t.dates.shiftTimes(segments)}
                    mark={<ShiftMark look={{ code, colour, icon }} status={status} />}
                    checked={checked}
                    onChange={(on) => {
                      const next = new Set(chosen);
                      if (on) next.add(id);
                      else next.delete(id);
                      setChosen(next);
                    }}
                  />
                </View>
                {checked ? (
                  <IconButton
                    icon="edit"
                    label={t.setup.changeTimes(label)}
                    onPress={() => setChanging(changing === id ? null : id)}
                  />
                ) : null}
              </View>
              {checked && changing === id ? (
                segments.length > 1 ? (
                  <Body soft>{t.setup.partsLater}</Body>
                ) : (
                  <View style={styles.row}>
                    <TimeField
                      label={t.edit.start}
                      value={part!.start}
                      onChange={(start) => change({ start })}
                    />
                    <TimeField
                      label={t.edit.end}
                      value={part!.end}
                      onChange={(end) => change({ end })}
                    />
                  </View>
                )
              ) : null}
            </View>
          );
        })}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  brand: { flexDirection: 'row', alignItems: 'center', gap: space.m, paddingTop: space.m },
  badge: {
    width: 64,
    height: 64,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grow: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.m, flexWrap: 'wrap' },
});
