import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { brand, radii, spacing, typography } from '@/constants/theme';
import { useAuth } from '@/src/auth/AuthProvider';
import {
  accountDeletionConfirmMessage,
  FULL_WITHDRAWAL_ORG_WARNING,
  LAST_OWNER_PROFILE_DELETE_HINT,
  linkedProfilesFromMe,
} from '@/src/features/linkedProfiles/linkedProfiles';
import { LinkedProfileSwitcher } from '@/src/ui/LinkedProfileSwitcher';

export default function SettingsScreen() {
  const { status, me, logout, changeProfile, profileBusy } = useAuth();
  const user = me?.user;
  const profiles = linkedProfilesFromMe(me);
  const hasSibling = profiles.length > 1;
  const currentHandle = user?.username || '';
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const runDelete = (entireIdentity: boolean) => {
    if (!user || profileBusy) return;
    const message = accountDeletionConfirmMessage({
      entireIdentity,
      hasSibling,
      currentHandle,
    });
    Alert.alert(entireIdentity ? '完全退会' : 'プロフィール削除', message, [
      { text: 'キャンセル', style: 'cancel' },
      {
        text: '削除する',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            setDeleteError(null);
            try {
              if (entireIdentity || !hasSibling) {
                await changeProfile({
                  type: 'withdraw',
                  userId: user.id,
                  confirmation: 'DELETE_ALL_PROFILES',
                });
                router.replace('/login');
                return;
              }
              await changeProfile({
                type: 'delete',
                userId: user.id,
                confirmation: 'DELETE_PROFILE',
              });
            } catch (err) {
              setDeleteError(
                err instanceof Error ? err.message : '削除できませんでした。'
              );
            }
          })();
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['left', 'right', 'bottom']}>
      <ScrollView
        contentContainerStyle={styles.body}
        contentInsetAdjustmentBehavior="automatic"
      >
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

        {status === 'authenticated' && user ? <LinkedProfileSwitcher /> : null}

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

        {status === 'authenticated' && user ? (
          <View style={styles.dangerBlock}>
            <Text style={styles.section}>その他の設定</Text>
            <Text style={styles.note}>
              {LAST_OWNER_PROFILE_DELETE_HINT}
              {FULL_WITHDRAWAL_ORG_WARNING}
            </Text>
            {deleteError ? (
              <Text style={styles.deleteError}>{deleteError}</Text>
            ) : null}
            <Pressable
              style={styles.dangerRow}
              disabled={profileBusy}
              onPress={() => runDelete(false)}
            >
              <Text style={styles.dangerText}>
                {hasSibling ? `@${currentHandle} を削除` : 'アカウントを削除'}
              </Text>
            </Pressable>
            {hasSibling ? (
              <Pressable
                style={styles.dangerRow}
                disabled={profileBusy}
                onPress={() => runDelete(true)}
              >
                <Text style={styles.dangerText}>WaseWaseから完全退会</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {status === 'authenticated' ? (
          <Pressable
            style={styles.logout}
            onPress={() => void logout()}
            accessibilityRole="button"
          >
            <Text style={styles.logoutText}>ログアウト</Text>
          </Pressable>
        ) : null}
      </ScrollView>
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
    marginBottom: spacing.sm,
    lineHeight: 18,
  },
  dangerBlock: { marginTop: spacing.sm },
  dangerRow: {
    backgroundColor: brand.surface,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    marginBottom: spacing.xs,
    borderWidth: 1,
    borderColor: brand.danger,
  },
  dangerText: { color: brand.danger, fontWeight: '700' },
  deleteError: {
    ...typography.meta,
    color: brand.danger,
    marginBottom: spacing.xs,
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
