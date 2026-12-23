import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import 'react-native-reanimated';

import { useColorScheme } from '@/components/useColorScheme';
import { brand } from '@/constants/theme';
import { AppProviders } from '@/src/providers/AppProviders';

export { ErrorBoundary } from 'expo-router';

export const unstable_settings = {
  anchor: '(tabs)',
};

SplashScreen.preventAutoHideAsync();

const lightTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: brand.wine,
    background: brand.canvas,
    card: brand.surface,
    text: brand.ink,
    border: brand.border,
  },
};

export default function RootLayout() {
  const [loaded, error] = useFonts({
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
  });

  useEffect(() => {
    if (error) throw error;
  }, [error]);

  useEffect(() => {
    if (loaded) {
      SplashScreen.hideAsync();
    }
  }, [loaded]);

  if (!loaded) {
    return null;
  }

  return <RootLayoutNav />;
}

function RootLayoutNav() {
  const colorScheme = useColorScheme();

  return (
    <AppProviders>
      <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : lightTheme}>
        <Stack>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen
            name="login"
            options={{ title: 'ログイン', presentation: 'card' }}
          />
          <Stack.Screen
            name="posts/[id]"
            options={{ title: '投稿', presentation: 'card' }}
          />
          <Stack.Screen
            name="users/[id]"
            options={{ title: 'プロフィール', presentation: 'card' }}
          />
          <Stack.Screen
            name="timetable/user/[userPk]"
            options={{ title: '時間割', presentation: 'card' }}
          />
          <Stack.Screen
            name="compose"
            options={{ title: '投稿する', presentation: 'modal' }}
          />
          <Stack.Screen
            name="settings/index"
            options={{
              title: '設定',
              presentation: 'card',
              headerShown: true,
              headerTransparent: false,
              headerLargeTitleEnabled: false,
            }}
          />
          <Stack.Screen
            name="settings/profile"
            options={{ title: 'プロフィール設定', presentation: 'card' }}
          />
          <Stack.Screen
            name="settings/linked-account"
            options={{
              title: 'アカウントを追加',
              presentation: 'card',
              headerShown: true,
              headerTransparent: false,
              headerLargeTitleEnabled: false,
            }}
          />
          <Stack.Screen
            name="settings/bookmarks"
            options={{ title: 'ブックマーク', presentation: 'card' }}
          />
          <Stack.Screen
            name="organizations/index"
            options={{ title: '学生団体', presentation: 'card' }}
          />
          <Stack.Screen
            name="organizations/[slug]"
            options={{ title: '団体', presentation: 'card' }}
          />
          <Stack.Screen
            name="organizations/chat/[roomId]"
            options={{ title: '団体チャット', presentation: 'card' }}
          />
          <Stack.Screen
            name="flea/[id]"
            options={{ title: 'フリマ商品', presentation: 'card' }}
          />
          <Stack.Screen
            name="flea/exhibit"
            options={{ title: '出品する', presentation: 'card' }}
          />
          <Stack.Screen
            name="flea/trades"
            options={{ title: '取引', presentation: 'card' }}
          />
          <Stack.Screen
            name="flea/chats/[roomId]"
            options={{ title: '取引チャット', presentation: 'card' }}
          />
          <Stack.Screen
            name="courses/[id]/index"
            options={{ title: '授業', presentation: 'card' }}
          />
          <Stack.Screen
            name="courses/[id]/talk"
            options={{ title: '授業トーク', presentation: 'card' }}
          />
          <Stack.Screen
            name="courses/talk/[roomId]"
            options={{ title: '授業トーク', presentation: 'card' }}
          />
          <Stack.Screen
            name="dm/index"
            options={{ title: 'メッセージ', presentation: 'card' }}
          />
          <Stack.Screen
            name="dm/[roomId]"
            options={{ title: 'チャット', presentation: 'card' }}
          />
          <Stack.Screen
            name="dm/groups/new"
            options={{ title: 'グループ作成', presentation: 'card' }}
          />
          <Stack.Screen
            name="dm/groups/[roomId]"
            options={{ title: 'グループ', presentation: 'card' }}
          />
          <Stack.Screen
            name="dm/requests"
            options={{ title: 'リクエスト', presentation: 'card' }}
          />
          <Stack.Screen
            name="notifications"
            options={{ title: '通知', presentation: 'card' }}
          />
          <Stack.Screen
            name="modal"
            options={{ presentation: 'modal', title: 'WaseWase 2.0' }}
          />
        </Stack>
      </ThemeProvider>
    </AppProviders>
  );
}
