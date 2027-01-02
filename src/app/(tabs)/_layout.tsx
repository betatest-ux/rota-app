import { Tabs } from 'expo-router';

import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t } from '@/i18n/en-GB';
import { Icon } from '@/ui/Icon';
import { safeTab } from '@/ui/SafeScreen';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';

export default function TabLayout() {
  const theme = useTheme();
  const { bottom } = useSafeAreaInsets();
  return (
    <Tabs
      screenLayout={safeTab}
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
        tabBarLabel: ({ color, children }) => (
          // The longest, Calendar, has to fit a fifth of a narrow phone.
          <Text
            kind="label"
            color={color}
            numberOfLines={1}
            maxFontSizeMultiplier={1.2}
            style={{ fontSize: 13 }}
          >
            {children}
          </Text>
        ),
        tabBarItemStyle: { paddingHorizontal: 0 },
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
        name="hours"
        options={{
          title: t.hours.tab,
          tabBarIcon: ({ color }) => <Icon name="clock" color={color as string} />,
        }}
      />
      <Tabs.Screen
        name="pay"
        options={{
          title: t.pay.tab,
          tabBarIcon: ({ color }) => <Icon name="money" color={color as string} />,
        }}
      />
      <Tabs.Screen
        name="leave"
        options={{
          title: t.leave.tab,
          tabBarIcon: ({ color }) => <Icon name="holiday" color={color as string} />,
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
