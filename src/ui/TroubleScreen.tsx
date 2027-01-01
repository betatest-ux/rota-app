import { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { t } from '@/i18n/en-GB';
import type { Trouble } from '@/services/calendar/CalendarProvider';
import { Button } from '@/ui/Button';
import { Body, Card } from '@/ui/Card';
import { space, useTheme } from '@/ui/theme';

/** Shown in place of the app when the rota cannot be opened. */
export function TroubleScreen({ problem, copies, startAgain, tryAgain }: Trouble) {
  const theme = useTheme();
  const [unusable, setUnusable] = useState<string[]>([]);
  const start = (copy: (typeof copies)[number] | null) => {
    try {
      startAgain(copy);
    } catch {
      if (copy) setUnusable((files) => [...files, copy.file]);
    }
  };
  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: theme.background }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Card title={t.trouble.title}>
          <Body>{t.trouble[problem]}</Body>
          <Button label={t.trouble.tryAgain} onPress={tryAgain} />
        </Card>
        {problem === 'damaged' ? (
          <Card title={t.trouble.copies}>
            <Body>{copies.length > 0 ? t.trouble.copiesHelp : t.trouble.noCopies}</Body>
            {copies.map((copy) =>
              unusable.includes(copy.file) ? (
                <Body key={copy.file}>{t.trouble.copyDamaged(t.when(copy.at))}</Body>
              ) : (
                <Button
                  key={copy.file}
                  label={t.trouble.useCopy(t.when(copy.at))}
                  onPress={() => start(copy)}
                />
              ),
            )}
            <Body soft>{t.trouble.startEmptyHelp}</Body>
            <Button label={t.trouble.startEmpty} onPress={() => start(null)} />
          </Card>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: space.m, gap: space.m },
});
