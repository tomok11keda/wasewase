import { SymbolView } from 'expo-symbols';
import { Tabs } from 'expo-router';

import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import { useClientOnlyValue } from '@/components/useClientOnlyValue';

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
            <SymbolView
              name={{ ios: 'house.fill', android: 'home', web: 'home' }}
              tintColor={color}
              size={26}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="discover"
        options={{
          title: '見つける',
          tabBarIcon: ({ color }) => (
            <SymbolView
              name={{ ios: 'magnifyingglass', android: 'search', web: 'search' }}
              tintColor={color}
              size={26}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="timetable"
        options={{
          title: '時間割',
          tabBarIcon: ({ color }) => (
            <SymbolView
              name={{ ios: 'calendar', android: 'calendar_month', web: 'calendar_month' }}
              tintColor={color}
              size={26}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="courses"
        options={{
          title: '授業',
          tabBarIcon: ({ color }) => (
            <SymbolView
              name={{
                ios: 'graduationcap.fill',
                android: 'school',
                web: 'school',
              }}
              tintColor={color}
              size={26}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="flea"
        options={{
          title: 'フリマ',
          tabBarIcon: ({ color }) => (
            <SymbolView
              name={{
                ios: 'bag.fill',
                android: 'shopping_bag',
                web: 'shopping_bag',
              }}
              tintColor={color}
              size={26}
            />
          ),
        }}
      />
    </Tabs>
  );
}
