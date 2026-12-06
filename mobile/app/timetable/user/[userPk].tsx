import { useQuery } from '@tanstack/react-query';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { TimetableReadOnlyGrid } from '@/components/TimetableReadOnlyGrid';
import { brand, radii, spacing, typography } from '@/constants/theme';
import { ApiClientError } from '@/src/api/client';
import { queryKeys } from '@/src/api/queryKeys';
import { fetchUserTimetableSlots } from '@/src/api/timetable';
import { useAuth } from '@/src/auth/AuthProvider';

function isPrivateError(err: unknown): boolean {
  if (err instanceof ApiClientError) {
    return err.code === 'private' || err.message === 'private';
  }
  if (err instanceof Error) {
    return err.message === 'private' || (err as { code?: string }).code === 'private';
  }
  return false;
}

export default function OtherUserTimetableScreen() {
  const rawPk = useLocalSearchParams<{ userPk: string }>().userPk;
  const ownerId = Number(rawPk);
  const { me, status } = useAuth();
  const viewerId = me?.user?.id ?? null;

  const isOwnSurface = viewerId != null && viewerId === ownerId;

  const slotsQuery = useQuery({
    queryKey: queryKeys.timetableUserSlots(ownerId, viewerId),
    enabled:
      Number.isFinite(ownerId) &&
      ownerId > 0 &&
      status === 'authenticated' &&
      !isOwnSurface,
    queryFn: ({ signal }) => fetchUserTimetableSlots(ownerId, { signal }),
    staleTime: 15_000,
    retry: (count, err) => {
      if (isPrivateError(err)) return false;
      return count < 2;
    },
  });

  if (!Number.isFinite(ownerId) || ownerId <= 0) {
    return (
      <SafeAreaView style={styles.safe}>
        <Text style={styles.error}>ユーザーIDが不正です</Text>
      </SafeAreaView>
    );
  }

  if (status !== 'authenticated') {
    return (
      <SafeAreaView style={styles.safe}>
        <Stack.Screen options={{ title: '時間割' }} />
        <View style={styles.center}>
          <Text style={styles.emptyTitle}>
            他の人の時間割はログイン後に表示されます。
          </Text>
          <Pressable style={styles.retry} onPress={() => router.push('/login')}>
            <Text style={styles.retryText}>ログイン</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  // Own surface → editable tab (clearly distinct from other-user read-only).
  if (isOwnSurface || slotsQuery.data?.is_own) {
    return (
      <SafeAreaView style={styles.safe}>
        <Stack.Screen options={{ title: '自分の時間割' }} />
        <View style={styles.center}>
          <Text style={styles.emptyTitle}>自分の時間割は編集画面で開けます</Text>
          <Text style={styles.hint}>
            他ユーザーの時間割とは区別して、時間割タブで編集・公開設定ができます。
          </Text>
          <Pressable
            style={styles.retry}
            onPress={() => router.replace('/(tabs)/timetable')}
          >
            <Text style={styles.retryText}>自分の時間割を開く</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const ownerName = slotsQuery.data?.owner.display_name || 'ユーザー';
  const title = `${ownerName}の時間割`;
  const privateBlocked =
    slotsQuery.isError && isPrivateError(slotsQuery.error);

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <Stack.Screen options={{ title }} />
      <View style={styles.header}>
        <Text style={styles.title}>{title}</Text>
        <View style={styles.badgeRow}>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>公開中 · 閲覧のみ</Text>
          </View>
        </View>
        <Text style={styles.lead}>
          この画面は他ユーザーの時間割です。編集や履修変更はできません。
        </Text>
      </View>

      {slotsQuery.isPending && !slotsQuery.data ? (
        <View style={styles.center}>
          <ActivityIndicator color={brand.wine} />
          <Text style={styles.hint}>時間割を読み込み中…</Text>
        </View>
      ) : privateBlocked ? (
        <View style={styles.center}>
          <Text style={styles.emptyTitle}>
            このユーザーの時間割は非公開です。
          </Text>
        </View>
      ) : slotsQuery.isError && !slotsQuery.data ? (
        <View style={styles.center}>
          <Text style={styles.error}>時間割を読み込めませんでした</Text>
          <Pressable
            style={styles.retry}
            onPress={() => void slotsQuery.refetch()}
          >
            <Text style={styles.retryText}>再試行</Text>
          </Pressable>
        </View>
      ) : (
        <TimetableReadOnlyGrid slots={slotsQuery.data?.slots ?? {}} />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: brand.canvas },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    gap: spacing.xs,
    backgroundColor: brand.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: brand.border,
  },
  title: { ...typography.title, color: brand.ink },
  lead: { ...typography.meta, color: brand.muted },
  badgeRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  badge: {
    backgroundColor: brand.wineSoft,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.sm,
  },
  badgeText: { ...typography.meta, color: brand.wine, fontWeight: '700' },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    padding: spacing.xl,
  },
  emptyTitle: { ...typography.section, color: brand.ink, textAlign: 'center' },
  hint: { ...typography.meta, color: brand.muted, textAlign: 'center' },
  error: { ...typography.section, color: brand.danger, textAlign: 'center' },
  retry: {
    backgroundColor: brand.wine,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radii.sm,
    marginTop: spacing.sm,
  },
  retryText: { color: '#fff', fontWeight: '700' },
});
