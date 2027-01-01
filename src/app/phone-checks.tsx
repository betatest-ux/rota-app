import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t } from '@/i18n/en-GB';
import { probes } from '@/probes/probes';
import { Button } from '@/ui/Button';
import { space, useTheme } from '@/ui/theme';

export default function PhoneChecksScreen() {
  const theme = useTheme();
  const { bottom } = useSafeAreaInsets();
  const [results, setResults] = useState<Record<string, string>>({});

  async function run({ id, run: check }: (typeof probes)[number]) {
    const show = (text: string) => setResults((previous) => ({ ...previous, [id]: text }));
    show(t.checks.working);
    await new Promise((resolve) => setTimeout(resolve, 50));
    try {
      show(await check());
    } catch (error) {
      show(t.checks.failed(error instanceof Error ? error.message : String(error)));
    }
  }

  return (
    <ScrollView contentContainerStyle={[styles.content, { paddingBottom: space.m + bottom }]}>
      <Text style={[styles.body, { color: theme.textSoft }]}>{t.checks.intro}</Text>
      {probes.map((probe) => (
        <View
          key={probe.id}
          style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.line }]}
        >
          <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>
            {probe.title}
          </Text>
          <Text accessibilityLiveRegion="polite" style={[styles.body, { color: theme.text }]}>
            {results[probe.id] ?? ('hint' in probe ? probe.hint : '')}
          </Text>
          <Button
            label={t.checks.run}
            accessibilityLabel={`${t.checks.run}: ${probe.title}`}
            onPress={() => void run(probe)}
          />
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.m, gap: space.m },
  card: { borderRadius: 14, borderWidth: 1, padding: space.m, gap: space.s },
  title: { fontSize: 19, fontWeight: '700' },
  body: { fontSize: 16, lineHeight: 24 },
});
