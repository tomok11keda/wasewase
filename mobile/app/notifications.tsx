import { FlashList } from '@shopify/flash-list';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useCallback } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { brand, radii, spacing, typography } from '@/constants/theme';
import {
  fetchNotifications,
  fetchNotificationsUnread,
  markNotificationsRead,
  resolveNotificationRoute,
} from '@/src/api/notifications';
import type { NotificationItem } from '@/src/api/notificationTypes';
import { queryKeys } from '@/src/api/queryKeys';
import { useAuth } from '@/src/auth/AuthProvider';

function formatRelative(iso: string): string {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return '';
  const diff = Date.now() - t;
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return 'たった今';
  if (mins < 60) return `${mins}分前`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}時間前`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}日前`;
  return new Date(iso).toLocaleDateString('ja-JP');
}

export default function NotificationsScreen() {
  const { me, status } = useAuth();
  const userId = me?.user?.id ?? null;
  const queryClient = useQueryClient();

  const listQuery = useQuery({
    queryKey: queryKeys.notifications(userId),
    enabled: status === 'authenticated',
    queryFn: async ({ signal }) => {
      const data = await fetchNotifications(true, { signal });
      queryClient.setQueryData(
        queryKeys.notifUnread(userId),
        data.unread_count
      );
      return data;
    },
    staleTime: 10_000,
  });

  const unreadQuery = useQuery({
    queryKey: queryKeys.notifUnread(userId),
    enabled: status === 'authenticated',
    queryFn: async ({ signal }) => {
      const data = await fetchNotificationsUnread({ signal });
      return data.unread_count;
    },
    staleTime: 15_000,
  });

  const markMutation = useMutation({
    mutationFn: () => markNotificationsRead(),
    onSuccess: (result) => {
      queryClient.setQueryData(queryKeys.notifUnread(userId), result.unread_count);
      void queryClient.invalidateQueries({
        queryKey: queryKeys.notifications(userId),
      });
    },
  });

  const items = listQuery.data?.notifications ?? [];
  // Opening the list marks read by default; prefer live unread query then payload.
  const unread =
    typeof unreadQuery.data === 'number'
      ? unreadQuery.data
      : listQuery.data?.unread_count ?? 0;

  const onRefresh = useCallback(() => {
    void listQuery.refetch();
    void unreadQuery.refetch();
  }, [listQuery, unreadQuery]);

  const onPressItem = useCallback((item: NotificationItem) => {
    const route = resolveNotificationRoute(item.spa_path);
    if (route) {
      router.push(route);
    }
  }, []);

  const renderItem = useCallback(
    ({ item }: { item: NotificationItem }) => (
      <Pressable
        style={[styles.row, !item.is_read && styles.rowUnread]}
        onPress={() => onPressItem(item)}
        accessibilityRole="button"
      >
        <View style={styles.rowBody}>
          <Text style={styles.message}>{item.message}</Text>
          <Text style={styles.time}>{formatRelative(item.created_at)}</Text>
        </View>
        {!item.is_read ? <View style={styles.dot} /> : null}
      </Pressable>
    ),
    [onPressItem]
  );

  if (status !== 'authenticated') {
    return (
      <SafeAreaView style={styles.safe} edges={['bottom']}>
        <View style={styles.center}>
          <Text style={styles.emptyTitle}>ログインが必要です</Text>
          <Text style={styles.hint}>通知を見るにはログインしてください</Text>
          <Pressable style={styles.retry} onPress={() => router.push('/login')}>
            <Text style={styles.retryText}>ログイン</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  let body;
  if (listQuery.isPending && items.length === 0) {
    body = (
      <View style={styles.center}>
        <ActivityIndicator color={brand.wine} />
        <Text style={styles.hint}>通知を読み込み中…</Text>
      </View>
    );
  } else if (listQuery.isError && items.length === 0) {
    body = (
      <View style={styles.center}>
        <Text style={styles.error}>通知を読み込めませんでした</Text>
        <Pressable style={styles.retry} onPress={() => void listQuery.refetch()}>
          <Text style={styles.retryText}>再試行</Text>
        </Pressable>
      </View>
    );
  } else {
    body = (
      <FlashList
        data={items}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderItem}
        refreshControl={
          <RefreshControl
            refreshing={listQuery.isRefetching}
            onRefresh={onRefresh}
            tintColor={brand.wine}
          />
        }
        ListEmptyComponent={
          <View style={styles.centerPad}>
            <Text style={styles.emptyTitle}>通知はまだありません</Text>
            <Text style={styles.hint}>新しい動きがあるとここに表示されます</Text>
          </View>
        }
        contentContainerStyle={styles.list}
        drawDistance={250}
      />
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <View style={styles.toolbar}>
        <Text style={styles.toolbarMeta}>
          {unread > 0 ? `未読 ${unread}件` : 'すべて既読'}
        </Text>
        <Pressable
          style={[styles.markBtn, unread === 0 && styles.markDisabled]}
          disabled={unread === 0 || markMutation.isPending}
          onPress={() => markMutation.mutate()}
        >
          <Text style={styles.markBtnText}>すべて既読にする</Text>
        </Pressable>
      </View>
      {body}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: brand.canvas },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: brand.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: brand.border,
  },
  toolbarMeta: { ...typography.meta, color: brand.muted },
  markBtn: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radii.sm,
    backgroundColor: brand.wineSoft,
  },
  markDisabled: { opacity: 0.45 },
  markBtnText: { ...typography.meta, color: brand.wine, fontWeight: '700' },
  list: { paddingBottom: spacing.xxl, flexGrow: 1 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: brand.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: brand.border,
  },
  rowUnread: { backgroundColor: brand.wineSoft },
  rowBody: { flex: 1, gap: 4 },
  message: { ...typography.body, color: brand.ink },
  time: { ...typography.meta, color: brand.muted },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: brand.wine,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    gap: spacing.sm,
  },
  centerPad: {
    paddingTop: spacing.xxl * 2,
    paddingHorizontal: spacing.xl,
    alignItems: 'center',
    gap: spacing.sm,
  },
  emptyTitle: { ...typography.section, color: brand.ink, textAlign: 'center' },
  hint: { ...typography.meta, color: brand.muted, textAlign: 'center' },
  error: { ...typography.section, color: brand.danger, textAlign: 'center' },
  retry: {
    marginTop: spacing.md,
    backgroundColor: brand.wine,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radii.sm,
  },
  retryText: { color: '#fff', fontWeight: '700' },
});
