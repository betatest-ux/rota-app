import * as Linking from 'expo-linking';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { AppState, StyleSheet, View } from 'react-native';

import { t } from '@/i18n/en-GB';
import { links } from '@/links';
import { useCalendar } from '@/services/calendar/CalendarProvider';
import { type Share, type ShownAs, isSame } from '@/services/phone-calendar/sync';
import type { ListedCalendar, PhoneCalendar } from '@/services/phone/types';
import { Button } from '@/ui/Button';
import { Body, Card, LinkRow, Notice } from '@/ui/Card';
import { CheckRow, Choices } from '@/ui/Field';
import { Screen } from '@/ui/Screen';
import { confirm } from '@/ui/confirm';

const plain = ({ id, title, account }: PhoneCalendar) => ({ id, title, account });

export default function CalendarsScreen() {
  const { keeper } = useCalendar();
  const { calendars } = keeper.phone;
  const { shareProblem } = useSyncExternalStore(keeper.subscribe, keeper.state, keeper.state);
  /** Null until it is known whether the app may look. */
  const [list, setList] = useState<ListedCalendar[] | null>(null);
  const [asked, setAsked] = useState(false);
  const [share, setShare] = useState(keeper.share);
  const [shown, setShown] = useState(keeper.shown);

  useEffect(() => {
    const look = async () => {
      if (await calendars.allowed()) setList(await calendars.list());
    };
    const check = () => void look().catch(() => undefined);
    check();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => subscription.remove();
  }, [calendars]);

  const allow = async () => {
    const granted = await calendars.ask();
    setAsked(true);
    if (granted) setList(await calendars.list());
  };
  const saveShare = (next: Share | null) => {
    setShare(next);
    void keeper.setShare(next);
  };
  const change = (each: ListedCalendar, on: boolean) => {
    const others = shown.filter((known) => !isSame(known, each));
    const next = on ? [...others, plain(each)] : others;
    setShown(next);
    void keeper.setShown(next);
  };
  const chosen = share && list?.find((each) => isSame(each, share.calendar));
  const mark = ({ colour }: ListedCalendar) => (
    <View style={[styles.dot, { backgroundColor: colour }]} />
  );
  const writable = list?.filter(({ canChange }) => canChange) ?? [];

  const problem =
    share && shareProblem
      ? shareProblem === 'gone'
        ? t.calendars.gone(share.calendar.title)
        : t.calendars[shareProblem]
      : null;

  return (
    <Screen>
      {problem ? <Notice>{problem}</Notice> : null}
      <Card title={t.calendars.shareTitle}>
        <Body>{t.calendars.shareHelp}</Body>
        <Body soft>{t.calendars.never}</Body>
        {share ? (
          <>
            <Body>{t.calendars.chosen(share.calendar.title)}</Body>
            <Choices<ShownAs>
              label={t.calendars.shownAs}
              help={t.calendars.shownAsHelp}
              value={share.shownAs}
              onChange={(shownAs) => saveShare({ ...share, shownAs })}
              options={(['work', 'name'] as const).map((value) => ({
                ...{ value, label: t.calendars.shownAsChoices[value] },
              }))}
            />
            <Body soft>{t.calendars.range}</Body>
            <Button
              kind="quiet"
              label={t.calendars.stop}
              onPress={() =>
                confirm(
                  ...([
                    t.calendars.stopTitle,
                    t.calendars.stopDetail,
                    t.calendars.stopYes,
                  ] as const),
                  () => saveShare(null),
                )
              }
            />
          </>
        ) : null}
        {list && !chosen
          ? writable.map((each) => (
              <LinkRow
                key={each.id}
                label={each.title}
                detail={each.account}
                mark={mark(each)}
                onPress={() =>
                  saveShare({ calendar: plain(each), shownAs: share?.shownAs ?? 'work' })
                }
              />
            ))
          : null}
        {list && writable.length === 0 ? <Body>{t.calendars.noneToChange}</Body> : null}
        {list ? null : <Button label={t.calendars.allow} onPress={() => void allow()} />}
        {asked && !list ? (
          <>
            <Notice>{t.calendars.denied}</Notice>
            <Button
              kind="secondary"
              label={t.reminders.openSettings}
              onPress={() => void Linking.openSettings()}
            />
          </>
        ) : null}
      </Card>

      <Card title={t.calendars.showTitle}>
        <Body>{t.calendars.showHelp}</Body>
        {list?.length === 0 ? <Body>{t.calendars.none}</Body> : null}
        {list
          ?.filter((each) => !share || !isSame(each, share.calendar))
          .map((each) => (
            <CheckRow
              key={each.id}
              label={each.title}
              detail={each.account}
              mark={mark(each)}
              checked={shown.some((known) => isSame(known, each))}
              onChange={(on) => change(each, on)}
            />
          ))}
        {list ? null : (
          <Button
            kind="secondary"
            label={t.calendars.allow}
            accessibilityLabel={`${t.calendars.allow}, ${t.calendars.showTitle}`}
            onPress={() => void allow()}
          />
        )}
      </Card>

      <Card title={t.calendars.guideTitle}>
        {t.calendars.guide.map((step, i) => (
          <Body key={step}>{`${i + 1}. ${step}`}</Body>
        ))}
        {(['google', 'apple', 'outlook'] as const).map((each) => (
          <LinkRow
            key={each}
            outside
            icon="share"
            label={t.calendars.guides[each]}
            onPress={() => void Linking.openURL(links.shareCalendar[each])}
          />
        ))}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({ dot: { width: 20, height: 20, borderRadius: 10 } });
