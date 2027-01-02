import { Stack, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Appearance, Platform } from 'react-native';

import { t } from '@/i18n/en-GB';
import { CalendarProvider, useLive } from '@/services/calendar/CalendarProvider';
import { onReminderTapped } from '@/services/phone';
import { safeScreen } from '@/ui/SafeScreen';
import { TroubleScreen } from '@/ui/TroubleScreen';
import { LockGate } from '@/ui/LockGate';
import { PlainUpdateGate, UpdateGate } from '@/ui/UpdateGate';
import { useLoadedFonts } from '@/ui/loaded-fonts';
import { fonts, useTheme } from '@/ui/theme';

export default function RootLayout() {
  if (!useLoadedFonts()) return null;
  return (
    <CalendarProvider
      trouble={(trouble) => (
        <PlainUpdateGate>
          <TroubleScreen {...trouble} />
        </PlainUpdateGate>
      )}
    >
      <StatusBar style="auto" />
      <LockGate>
        <UpdateGate>
          <Screens />
        </UpdateGate>
      </LockGate>
    </CalendarProvider>
  );
}

export type AppearanceSetting = 'system' | 'light' | 'dark';

function Screens() {
  const theme = useTheme();
  // Nothing else makes sense until there is a job, so setting up comes first.
  const ready = useLive((store) => store.jobs().length > 0);
  const appearance = useLive((store) => store.setting<AppearanceSetting>('appearance', 'system'));
  useEffect(() => {
    // The browser preview has no such setting.
    if (Platform.OS === 'web') return;
    Appearance.setColorScheme(appearance === 'system' ? 'unspecified' : appearance);
  }, [appearance]);
  useEffect(() => {
    if (!ready) return;
    return onReminderTapped(({ kind, id }) =>
      router.push(
        kind === 'shift'
          ? { pathname: '/shift/[id]', params: { id } }
          : { pathname: '/appointment/[id]', params: { id } },
      ),
    );
  }, [ready]);

  return (
    <Stack
      screenLayout={safeScreen}
      screenOptions={{
        contentStyle: { backgroundColor: theme.background },
        headerStyle: { backgroundColor: theme.surface },
        headerTintColor: theme.primary,
        headerTitleStyle: { fontFamily: fonts.heading, color: theme.text },
      }}
    >
      <Stack.Protected guard={ready} redirectTo="setup">
        {/* The title is only used by the back button on the next screen. */}
        <Stack.Screen name="(tabs)" options={{ title: t.app.home, headerShown: false }} />
        <Stack.Screen name="shift/[id]" options={{ title: t.edit.shift }} />
        <Stack.Screen name="appointment/[id]" options={{ title: t.edit.appointment }} />
        <Stack.Screen name="jobs" options={{ title: t.edit.jobs }} />
        <Stack.Screen name="job/[id]" options={{ title: t.edit.job }} />
        <Stack.Screen name="shift-types" options={{ title: t.edit.shiftTypes }} />
        <Stack.Screen name="shift-type/[id]" options={{ title: t.edit.shiftType }} />
        <Stack.Screen name="patterns" options={{ title: t.patterns.title }} />
        <Stack.Screen name="pattern/[id]" options={{ title: t.patterns.edit }} />
        <Stack.Screen name="checks" options={{ title: t.hours.settings }} />
        <Stack.Screen name="my-pay/[id]" options={{ title: t.pay.setupTitle }} />
        <Stack.Screen name="pay-rule/[id]" options={{ title: t.pay.addExtra }} />
        <Stack.Screen name="payslip/[id]" options={{ title: t.pay.payslip }} />
        <Stack.Screen name="my-leave/[id]" options={{ title: t.leave.settings }} />
        <Stack.Screen name="time-off/[id]" options={{ title: t.leave.editTitle }} />
        <Stack.Screen name="leave-planner/[id]" options={{ title: t.leave.plannerTitle }} />
        <Stack.Screen name="reminders" options={{ title: t.reminders.title }} />
        <Stack.Screen name="reminder/[id]" options={{ title: t.reminders.edit }} />
        <Stack.Screen name="calendars" options={{ title: t.calendars.title }} />
        <Stack.Screen name="import" options={{ title: t.importing.title }} />
        <Stack.Screen name="share" options={{ title: t.sharing.title }} />
        <Stack.Screen name="report" options={{ title: t.reports.title }} />
        <Stack.Screen name="compare" options={{ title: t.together.title }} />
        <Stack.Screen name="optional-ad" options={{ title: t.optionalAd.title }} />
        <Stack.Screen name="search" options={{ title: t.search.title }} />
        <Stack.Screen name="settings" options={{ title: t.more.settings }} />
      </Stack.Protected>
      <Stack.Protected guard={!ready} redirectTo="(tabs)">
        <Stack.Screen name="setup" options={{ title: t.app.home, headerShown: false }} />
      </Stack.Protected>
      <Stack.Screen name="backup" options={{ title: t.backup.title }} />
      <Stack.Screen name="about" options={{ title: t.more.about }} />
      <Stack.Screen name="phone-checks" options={{ title: t.checks.title }} />
    </Stack>
  );
}
