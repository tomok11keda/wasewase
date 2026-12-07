import { router, Stack } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { brand, radii, spacing, typography } from '@/constants/theme';
import { useAuth } from '@/src/auth/AuthProvider';

export default function SettingsScreen() {
  const { status, me, logout } = useAuth();
  const user = me?.user;

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <Stack.Screen options={{ title: '設定' }} />
      <View style={styles.body}>
        {status === 'authenticated' && user ? (
          <View style={styles.account}>
            <Text style={styles.section}>アカウント</Text>
            <Text style={styles.name}>{user.display_name || user.username}</Text>
            <Text style={styles.meta}>
              @{user.username}
              {user.email ? ` · ${user.email}` : ''}
            </Text>
          </View>
        ) : (
          <View style={styles.account}>
            <Text style={styles.hint}>ログインすると設定を利用できます</Text>
            <Pressable style={styles.row} onPress={() => router.push('/login')}>
              <Text style={styles.rowText}>ログイン</Text>
            </Pressable>
          </View>
        )}

        <Text style={styles.section}>メニュー</Text>
        <Pressable
          style={styles.row}
          onPress={() => router.push('/settings/profile')}
        >
          <Text style={styles.rowText}>プロフィール・アバター</Text>
          <Text style={styles.chevron}>›</Text>
        </Pressable>
        {status === 'authenticated' && user?.id ? (
          <Pressable
            style={styles.row}
            onPress={() => router.push(`/settings/bookmarks`)}
          >
            <Text style={styles.rowText}>ブックマーク</Text>
            <Text style={styles.chevron}>›</Text>
          </Pressable>
        ) : null}
        <Pressable
          style={styles.row}
          onPress={() => router.push('/organizations')}
        >
          <Text style={styles.rowText}>学生団体</Text>
          <Text style={styles.chevron}>›</Text>
        </Pressable>
        <Pressable style={styles.row} onPress={() => router.push('/notifications')}>
          <Text style={styles.rowText}>通知一覧</Text>
          <Text style={styles.chevron}>›</Text>
        </Pressable>

        <Text style={styles.note}>
          通知の詳細設定や退会用の JSON API
          は未提供のため、この画面では一覧・ログアウトのみ対応しています。ブロックは各ユーザープロフィールから操作できます。
        </Text>

        {status === 'authenticated' ? (
          <Pressable
            style={styles.logout}
            onPress={() => void logout()}
            accessibilityRole="button"
          >
            <Text style={styles.logoutText}>ログアウト</Text>
          </Pressable>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: brand.canvas },
  body: { padding: spacing.lg, gap: spacing.xs },
  account: {
    backgroundColor: brand.surface,
    borderRadius: radii.md,
    padding: spacing.md,
    marginBottom: spacing.md,
    gap: 4,
  },
  section: {
    ...typography.meta,
    color: brand.muted,
    fontWeight: '700',
    marginTop: spacing.md,
    marginBottom: spacing.xs,
  },
  name: { ...typography.section, color: brand.ink },
  meta: { ...typography.meta, color: brand.muted },
  hint: { ...typography.body, color: brand.muted },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: brand.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderRadius: radii.md,
    marginBottom: spacing.xs,
  },
  rowText: { ...typography.body, color: brand.ink, fontWeight: '600' },
  chevron: { ...typography.section, color: brand.muted },
  note: {
    ...typography.meta,
    color: brand.muted,
    marginTop: spacing.md,
    lineHeight: 18,
  },
  logout: {
    marginTop: spacing.xl,
    backgroundColor: brand.surface,
    borderWidth: 1,
    borderColor: brand.danger,
    borderRadius: radii.md,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  logoutText: { color: brand.danger, fontWeight: '700' },
});
