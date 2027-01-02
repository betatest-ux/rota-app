import { useEffect, useMemo, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import { type FreeDay, freeTogether } from '@/domain/share/together';
import { addDays } from '@/domain/time/periods';
import { t } from '@/i18n/en-GB';
import { useCalendar, useLive } from '@/services/calendar/CalendarProvider';
import { files } from '@/services/files';
import { NoCamera, type PickedFile } from '@/services/files/types';
import { isSame } from '@/services/phone-calendar/sync';
import type { ListedCalendar } from '@/services/phone/types';
import {
  CODE_DAYS,
  type CalendarPerson,
  FILE_DAYS,
  addPerson,
  myBusy,
  mySnapshot,
  openSent,
  readCalendarPeople,
  readPeople,
  removePerson,
} from '@/services/share/people';
import { dataUri, qrPicture } from '@/services/share/qr';
import { Button, IconButton } from '@/ui/Button';
import { Body, Card, LinkRow, Notice } from '@/ui/Card';
import { CheckRow, Choices, Field } from '@/ui/Field';
import { Line } from '@/ui/Line';
import { Screen } from '@/ui/Screen';
import { useSend } from '@/ui/share/useSend';
import { space } from '@/ui/theme';
import { useToday } from '@/ui/useNow';

/** How far ahead to look. */
const AHEAD = 182;
const AT_A_TIME = 20;

/** Finds the time everybody has off, from rotas people have sent or calendars they share. */
export default function CompareScreen() {
  const today = useToday();
  const { store, actions, keeper } = useCalendar();
  const sent = useLive(readPeople);
  const [calendars, setCalendars] = useState(keeper.people);
  const [fromCalendars, setFromCalendars] = useState<CalendarPerson[]>([]);
  const [left, setLeft] = useState<ReadonlySet<string>>(new Set());
  const [message, setMessage] = useState<{ text: string; bad: boolean } | null>(null);
  const [allDayOnly, setAllDayOnly] = useState(true);
  const [most, setMost] = useState(AT_A_TIME);
  const last = addDays(today, AHEAD);

  useEffect(() => {
    let here = true;
    readCalendarPeople(keeper.phone.calendars, calendars, today, last).then(
      (people) => here && setFromCalendars(people),
      () => here && setFromCalendars([]),
    );
    return () => {
      here = false;
    };
  }, [keeper, calendars, today, last]);

  const people = [
    ...sent
      .filter(({ to }) => to >= today)
      .map(({ id, name, to, busy }) => ({ id, name, until: to, busy })),
    ...fromCalendars.map(({ id, calendar, busy }) => ({
      ...{ id, name: calendar.title, until: last, busy },
    })),
  ];
  const chosen = people.filter(({ id }) => !left.has(id));
  const until = chosen.reduce((least, each) => (each.until < least ? each.until : least), last);
  const mine = useLive((s) => myBusy(s, today, last), [today, last]);
  const key = chosen.map(({ id, busy }) => `${id} ${busy.length} ${busy[0]?.start}`).join();
  const days = useMemo(
    () =>
      chosen.length === 0
        ? []
        : freeTogether([{ id: ME, busy: mine }, ...chosen], today, until).filter(
            ({ allDay }) => allDay || !allDayOnly,
          ),
    // `chosen` is a new list every time, so what it holds is in `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, mine, today, until, allDayOnly],
  );
  const nameOf = (id: string) =>
    id === ME ? t.together.you : (people.find((each) => each.id === id)?.name ?? '');
  const detailOf = (day: FreeDay) =>
    [
      day.allDay
        ? t.together.allDay
        : day.minutes > 0
          ? t.together.part(day.from, day.to, day.minutes)
          : '',
      day.justFinished.length > 0 ? t.together.justFinished(day.justFinished.map(nameOf)) : '',
    ]
      .filter((part) => part !== '')
      .join(', ');

  const open = async (pick: () => Promise<PickedFile | null>, isFile: boolean) => {
    setMessage(null);
    try {
      const picked = await pick();
      if (!picked) return;
      const text = await openSent(files.reader, picked.url, await files.bytes(picked.url));
      files.forget(picked.url);
      const added = text && addPerson(store, actions.newId, text, t.together.noName);
      setMessage(
        added
          ? { text: t.together.added(added.name), bad: false }
          : { text: isFile ? t.together.notAFile : t.together.notFound, bad: true },
      );
    } catch (error) {
      const text = error instanceof NoCamera ? t.importing.noCamera : t.together.notFound;
      setMessage({ text, bad: true });
    }
  };
  const saveCalendars = (next: typeof calendars) => {
    keeper.setPeople(next);
    setCalendars(next);
  };
  const tick = (id: string, on: boolean) => {
    const next = new Set(left);
    if (on) next.delete(id);
    else next.add(id);
    setLeft(next);
  };
  const person = (id: string, name: string, detail: string, usable: boolean, drop: () => void) => (
    <View key={id} style={styles.row}>
      <View style={styles.grow}>
        {usable ? (
          <CheckRow
            label={name}
            detail={detail}
            checked={!left.has(id)}
            onChange={(on) => tick(id, on)}
          />
        ) : (
          <Body soft>{`${name}. ${detail}`}</Body>
        )}
      </View>
      <IconButton icon="bin" label={t.together.remove(name)} onPress={drop} />
    </View>
  );

  return (
    <Screen>
      <Body soft>{t.together.help}</Body>
      {message?.bad ? <Notice>{message.text}</Notice> : null}
      {message && !message.bad ? <Body>{message.text}</Body> : null}

      <Card title={t.together.people}>
        {sent.length + calendars.length === 0 ? <Body>{t.together.none}</Body> : null}
        {sent.map(({ id, name, to }) =>
          person(
            id,
            name,
            to >= today ? t.together.until(to) : t.together.ended(to),
            to >= today,
            () => removePerson(store, id),
          ),
        )}
        {calendars.map((calendar) => {
          const found = fromCalendars.find((each) => isSame(each.calendar, calendar));
          return person(
            found?.id ?? calendar.id,
            calendar.title,
            found
              ? t.together.calendar(calendar.title, calendar.account)
              : t.calendars.gone(calendar.title),
            found !== undefined,
            () => saveCalendars(calendars.filter((each) => !isSame(each, calendar))),
          );
        })}
      </Card>

      {chosen.length > 0 ? (
        <Card title={chosen.length === 1 ? t.together.resultsTwo : t.together.results}>
          <Choices
            label={t.together.filter}
            value={allDayOnly}
            onChange={setAllDayOnly}
            options={[
              { value: true, label: t.together.kinds.allDay },
              { value: false, label: t.together.kinds.part },
            ]}
          />
          {days.length === 0 ? <Body>{t.together.nothing}</Body> : null}
          {days.slice(0, most).map((day) => (
            <Line key={day.date} label={t.dates.day(day.date)} amount={detailOf(day)} />
          ))}
          {days.length > most ? (
            <Button
              kind="quiet"
              label={t.together.more}
              onPress={() => setMost(most + AT_A_TIME)}
            />
          ) : null}
          <Body soft>{t.together.known(until)}</Body>
        </Card>
      ) : null}

      <Card title={t.together.add}>
        <Body>{t.together.addHelp}</Body>
        <Button
          icon="camera"
          label={t.together.take}
          onPress={() => void open(files.takePicture, false)}
        />
        <Button
          kind="secondary"
          icon="picture"
          label={t.together.choose}
          onPress={() => void open(files.choosePicture, false)}
        />
        <Button
          kind="secondary"
          icon="list"
          label={t.together.file}
          onPress={() => void open(files.chooseFile, true)}
        />
        <AddCalendar
          has={calendars}
          onAdd={(calendar) => saveCalendars([...calendars, calendar])}
        />
      </Card>
      <SendMine today={today} />
    </Screen>
  );
}
const ME = 'me';

function AddCalendar(props: {
  has: Parameters<typeof isSame>[0][];
  onAdd: (calendar: Parameters<typeof isSame>[0]) => void;
}) {
  const { keeper } = useCalendar();
  const { calendars } = keeper.phone;
  const [list, setList] = useState<ListedCalendar[] | null>(null);
  const [denied, setDenied] = useState(false);
  const look = async () => {
    if (await calendars.ask()) setList(await calendars.list());
    else setDenied(true);
  };
  const own = keeper.share()?.calendar;
  const others = list?.filter(
    (each) => !props.has.some((one) => isSame(one, each)) && !(own && isSame(own, each)),
  );
  if (!others)
    return (
      <>
        <Button
          kind="secondary"
          icon="calendar"
          label={t.together.useCalendar}
          onPress={() => void look().catch(() => setDenied(true))}
        />
        {denied ? <Notice>{t.calendars.denied}</Notice> : null}
      </>
    );
  return (
    <>
      <Body>{t.together.calendarHelp}</Body>
      <Body soft>{t.together.calendarLimit}</Body>
      {others.length === 0 ? <Body>{t.together.noCalendars}</Body> : null}
      {others.map((each) => (
        <LinkRow
          key={each.id}
          icon="calendar"
          label={each.title}
          detail={each.account}
          onPress={() => {
            props.onAdd({ id: each.id, title: each.title, account: each.account });
            setList(null);
          }}
        />
      ))}
    </>
  );
}

function SendMine({ today }: { today: string }) {
  const { store } = useCalendar();
  const [name, setName] = useState(() => store.setting('sharing', { name: '' }).name ?? '');
  const [shown, setShown] = useState(false);
  const { state, send } = useSend();
  const code = useLive(
    (s) => (shown ? dataUri(qrPicture(mySnapshot(s, name, today, CODE_DAYS))) : null),
    [shown, name, today],
  );
  const keepName = () =>
    store.quietly(() =>
      store.saveSetting('sharing', { ...store.setting<object>('sharing', {}), name: name.trim() }),
    );
  return (
    <Card title={t.together.mine}>
      <Body>{t.together.mineHelp}</Body>
      <Field
        label={t.together.name}
        value={name}
        maxLength={40}
        autoCapitalize="words"
        onChangeText={setName}
      />
      {code ? (
        <>
          <View style={styles.code}>
            <Image
              accessibilityLabel={t.together.code}
              source={{ uri: code }}
              style={styles.picture}
            />
          </View>
          <Body soft>{t.together.codeUntil(addDays(today, CODE_DAYS - 1))}</Body>
        </>
      ) : null}
      {state === 'failed' ? <Notice>{t.sharing.failed}</Notice> : null}
      <Button
        label={shown ? t.together.hideCode : t.together.showCode}
        disabled={name.trim() === ''}
        onPress={() => {
          keepName();
          setShown(!shown);
        }}
      />
      <Button
        kind="secondary"
        icon="share"
        label={t.together.send}
        disabled={name.trim() === '' || state === 'working'}
        onPress={() => {
          keepName();
          send(() =>
            files.share(t.together.fileName, 'myshifts', mySnapshot(store, name, today, FILE_DAYS)),
          );
        }}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  grow: { flex: 1 },
  // Always dark on white, as some cameras cannot read a code the other way round.
  code: { backgroundColor: '#ffffff', alignItems: 'center', padding: space.s },
  picture: { width: '100%', maxWidth: 360, aspectRatio: 1 },
});
