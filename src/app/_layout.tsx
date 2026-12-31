import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { t } from '@/i18n/en-GB';
import { useTheme } from '@/ui/theme';

export default function RootLayout() {
  const theme = useTheme();
  return (
    <>
      <StatusBar style="auto" />
      <Stack
        screenOptions={{
          contentStyle: { backgroundColor: theme.background },
          headerStyle: { backgroundColor: theme.surface },
          headerTintColor: theme.text,
        }}
      >
        {/* The title is never shown here. The back button on the next screen uses it. */}
        <Stack.Screen name="index" options={{ title: t.app.home, headerShown: false }} />
        <Stack.Screen name="phone-checks" options={{ title: t.checks.title }} />
      </Stack>
    </>
  );
}
