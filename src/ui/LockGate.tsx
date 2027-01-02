import { type ReactNode, useEffect, useState, useSyncExternalStore } from 'react';
import { AppState, StyleSheet, View } from 'react-native';

import { t } from '@/i18n/en-GB';
import { useCalendar } from '@/services/calendar/CalendarProvider';
import { Button } from '@/ui/Button';
import { Covered } from '@/ui/Covered';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';

/** Asks for the phone's own lock, if the user has chosen that. */
export function LockGate({ children }: { children: ReactNode }) {
  const { lock } = useCalendar();
  const theme = useTheme();
  const locked = useSyncExternalStore(lock.subscribe, lock.isLocked, lock.isLocked);
  /** Hides the rota in the phone's list of open apps. */
  const [away, setAway] = useState(false);
  useEffect(() => {
    void lock.unlock();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') lock.back();
      if (state === 'background') lock.left();
      setAway(state !== 'active' && lock.isOn());
    });
    return () => subscription.remove();
  }, [lock]);
  return (
    <Covered
      show={locked || away}
      cover={
        locked ? (
          <Screen top>
            <Text kind="title">{t.lock.title}</Text>
            <Button label={t.lock.unlock} onPress={() => void lock.unlock()} />
          </Screen>
        ) : (
          <View style={[styles.blank, { backgroundColor: theme.background }]} />
        )
      }
    >
      {children}
    </Covered>
  );
}

const styles = StyleSheet.create({ blank: { flex: 1 } });
