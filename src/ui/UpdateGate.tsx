import { type ReactNode, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AppState, BackHandler, Keyboard, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import BackupScreen from '@/app/backup';
import { t } from '@/i18n/en-GB';
import { useCalendar, useLive } from '@/services/calendar/CalendarProvider';
import { updates } from '@/services/updates';
import { readWidgets } from '@/services/widgets/widgets';
import { Button } from '@/ui/Button';
import { Body, Card } from '@/ui/Card';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { space, useTheme } from '@/ui/theme';
import { useNow } from '@/ui/useNow';

/**
 * Covers the app when an update has to be installed (PLAN.md section 4.1). What is underneath stays
 * as it was, so if the signal goes, the user carries on where they were.
 */
function Gate(props: { children: ReactNode; cover: ReactNode; show: boolean }) {
  useEffect(() => {
    void updates.look();
    const stop = updates.watchSignal();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void updates.look();
    });
    return () => {
      stop();
      subscription.remove();
    };
  }, []);
  const { show } = props;
  useEffect(() => {
    if (!show) return;
    Keyboard.dismiss();
    // Back would move the screens that are hidden.
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => subscription.remove();
  }, [show]);
  return (
    <View style={styles.all}>
      <View style={show ? styles.hidden : styles.all}>{props.children}</View>
      {show ? props.cover : null}
    </View>
  );
}
const useDecision = () => useSyncExternalStore(updates.subscribe, updates.state, updates.state);

function Needed({ before, children }: { before?: () => void; children?: ReactNode }) {
  const [starting, setStarting] = useState(false);
  const here = useRef(true);
  useEffect(
    () => () => {
      here.current = false;
    },
    [],
  );
  const start = async () => {
    setStarting(true);
    before?.();
    await updates.start();
    if (here.current) setStarting(false);
  };
  return (
    <Screen top>
      <Text kind="title">{t.updates.title}</Text>
      <Body>{t.updates.text}</Body>
      <Button
        label={starting ? t.updates.starting : t.updates.now}
        disabled={starting}
        onPress={() => void start()}
      />
      {children}
    </Screen>
  );
}

/** For when the rota itself cannot be opened. A newer version may be what it needs. */
export function PlainUpdateGate({ children }: { children: ReactNode }) {
  return (
    <Gate show={useDecision() === 'needed'} cover={<Needed />}>
      {children}
    </Gate>
  );
}

/** Keeps the next shift and a backup in reach, so nobody is caught out just before work. */
export function UpdateGate({ children }: { children: ReactNode }) {
  const { backups, told } = useCalendar();
  const decision = useDecision();
  const [told_, setTold] = useState(() => told.has('update.tooOld'));
  const tooOld = decision === 'tooOld' && !told_;
  const cover = tooOld ? (
    <Screen top>
      <Text kind="title">{t.updates.tooOldTitle}</Text>
      <Body>{t.updates.tooOldText}</Body>
      <Button
        label={t.updates.carryOn}
        onPress={() => {
          told.remember('update.tooOld');
          setTold(true);
        }}
      />
    </Screen>
  ) : (
    <NeededWithRota
      before={() => {
        try {
          backups.takeCopy('update');
        } catch {
          // The phone may be full. The new version makes its own copy before changing anything.
        }
      }}
    />
  );
  return (
    <Gate show={decision === 'needed' || tooOld} cover={cover}>
      {children}
    </Gate>
  );
}

function NeededWithRota({ before }: { before: () => void }) {
  const theme = useTheme();
  const { top } = useSafeAreaInsets();
  const now = useNow();
  const next = useLive((store) => readWidgets(store, now * 60_000).next[0]?.props, [now]);
  const [backingUp, setBackingUp] = useState(false);
  if (backingUp)
    return (
      <View style={[styles.all, { paddingTop: top, backgroundColor: theme.background }]}>
        <View style={styles.back}>
          <Button
            kind="quiet"
            icon="left"
            label={t.updates.back}
            onPress={() => setBackingUp(false)}
          />
        </View>
        <BackupScreen />
      </View>
    );
  return (
    <Needed before={before}>
      {next?.name ? (
        <Card title={next.label}>
          <Text kind="strong">{next.name}</Text>
          <Body>{next.when}</Body>
        </Card>
      ) : null}
      <Button
        kind="secondary"
        icon="backup"
        label={t.updates.backup}
        onPress={() => setBackingUp(true)}
      />
    </Needed>
  );
}

const styles = StyleSheet.create({
  all: { flex: 1 },
  // Out of sight for screen readers as well.
  hidden: { display: 'none' },
  back: { paddingHorizontal: space.m, alignItems: 'flex-start' },
});
