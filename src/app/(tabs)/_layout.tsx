import { Tabs } from 'expo-router';

import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t } from '@/i18n/en-GB';
import { Icon } from '@/ui/Icon';
import { fonts, useTheme } from '@/ui/theme';

export default function TabLayout() {
  const theme = useTheme();
  const { bottom } = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: theme.primary,
        tabBarInactiveTintColor: theme.textSoft,
        tabBarStyle: {
          backgroundColor: theme.surface,
          borderTopColor: theme.line,
          height: 62 + bottom,
          paddingTop: 4,
        },
        tabBarLabelStyle: { fontFamily: fonts.strong, fontSize: 13 },
        sceneStyle: { backgroundColor: theme.background },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t.calendar.tab,
          tabBarIcon: ({ color }) => <Icon name="month" color={color as string} />,
        }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: t.more.tab,
          tabBarIcon: ({ color }) => <Icon name="more" color={color as string} />,
        }}
      />
    </Tabs>
  );
}
