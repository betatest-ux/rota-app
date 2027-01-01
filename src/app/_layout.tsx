import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { t } from '@/i18n/en-GB';
import { CalendarProvider } from '@/services/calendar/CalendarProvider';
import { TroubleScreen } from '@/ui/TroubleScreen';
import { useTheme } from '@/ui/theme';

export default function RootLayout() {
  const theme = useTheme();
  return (
    <CalendarProvider trouble={(trouble) => <TroubleScreen {...trouble} />}>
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
        <Stack.Screen name="backup" options={{ title: t.backup.title }} />
        <Stack.Screen name="phone-checks" options={{ title: t.checks.title }} />
      </Stack>
    </CalendarProvider>
  );
}
