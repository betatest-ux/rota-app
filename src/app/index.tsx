import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { t } from '@/i18n/en-GB';
import { links } from '@/links';
import { useCalendar } from '@/services/calendar/CalendarProvider';
import { Button } from '@/ui/Button';
import { Body, Card } from '@/ui/Card';
import { space, useTheme } from '@/ui/theme';

export default function HomeScreen() {
  const theme = useTheme();
  const { backups } = useCalendar();
  const [remind, setRemind] = useState(() => backups.status().remind);
  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text accessibilityRole="header" style={[styles.name, { color: theme.text }]}>
          {t.app.name}
        </Text>
        <Text style={[styles.tagline, { color: theme.primary }]}>{t.app.tagline}</Text>
        <Text style={[styles.body, { color: theme.text }]}>{t.app.partOf}</Text>
        <Text style={[styles.body, { color: theme.textSoft }]}>{t.app.early}</Text>
        {remind ? (
          <Card>
            <Body>{t.backup.remind}</Body>
            <Button
              label={t.backup.remindLater}
              onPress={() => {
                backups.closeReminder();
                setRemind(false);
              }}
            />
          </Card>
        ) : null}
        <Button label={t.backup.open} onPress={() => router.push('/backup')} />
        <Button label={t.checks.open} onPress={() => router.push('/phone-checks')} />
        <Button label={t.app.visitSite} onPress={() => void Linking.openURL(links.home)} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'center', padding: space.l, gap: space.m },
  name: { fontSize: 32, fontWeight: '800' },
  tagline: { fontSize: 22, fontWeight: '600' },
  body: { fontSize: 17, lineHeight: 26 },
});
