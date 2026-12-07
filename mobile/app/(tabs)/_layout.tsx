import { Tabs } from 'expo-router';

import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import { useClientOnlyValue } from '@/components/useClientOnlyValue';
import { TabBarIcon } from '@/components/TabBarIcon';

/**
 * First RN store release keeps production Capacitor tab parity:
 * ホーム → 見つける → 時間割 → 授業 → フリマ
 * Coupons are not a student tab yet (future: after flea moves into Discover).
 */
export default function TabLayout() {
  const colorScheme = useColorScheme() ?? 'light';
  const palette = Colors[colorScheme];

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: palette.tint,
        tabBarInactiveTintColor: palette.tabIconDefault,
        headerShown: useClientOnlyValue(false, true),
        // Keep Home FlashList scroll position when switching tabs.
        freezeOnBlur: true,
        tabBarStyle: {
          backgroundColor: palette.surface,
          borderTopColor: palette.border,
        },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'ホーム',
          headerTitle: 'わせわせ',
          tabBarIcon: ({ color }) => (
            <TabBarIcon color={color} ios="house.fill" android="home" webGlyph="⌂" />
          ),
        }}
      />
      <Tabs.Screen
        name="discover"
        options={{
          title: '見つける',
          tabBarIcon: ({ color }) => (
            <TabBarIcon
              color={color}
              ios="magnifyingglass"
              android="search"
              webGlyph="⌕"
            />
          ),
        }}
      />
      <Tabs.Screen
        name="timetable"
        options={{
          title: '時間割',
          tabBarIcon: ({ color }) => (
            <TabBarIcon
              color={color}
              ios="calendar"
              android="calendar_month"
              webGlyph="▦"
            />
          ),
        }}
      />
      <Tabs.Screen
        name="courses"
        options={{
          title: '授業',
          tabBarIcon: ({ color }) => (
            <TabBarIcon
              color={color}
              ios="graduationcap.fill"
              android="school"
              webGlyph="🎓"
            />
          ),
        }}
      />
      <Tabs.Screen
        name="flea"
        options={{
          title: 'フリマ',
          tabBarIcon: ({ color }) => (
            <TabBarIcon
              color={color}
              ios="bag.fill"
              android="shopping_bag"
              webGlyph="👜"
            />
          ),
        }}
      />
    </Tabs>
  );
}
