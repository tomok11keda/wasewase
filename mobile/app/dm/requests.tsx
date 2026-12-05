import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { useCallback } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { brand, radii, spacing, typography } from '@/constants/theme';
import {
  acceptMessageRequest,
  declineMessageRequest,
  fetchMessageRequests,
} from '@/src/api/dm';
import type { MessageRequestItem } from '@/src/api/dmTypes';
import { queryKeys } from '@/src/api/queryKeys';
import { useAuth } from '@/src/auth/AuthProvider';

export default function MessageRequestsScreen() {
  const { me, status } = useAuth();
  const userId = me?.user?.id ?? null;
  const queryClient = useQueryClient();

  const requestsQuery = useQuery({
    queryKey: queryKeys.dmMessageRequests(userId),
    enabled: status === 'authenticated',
    queryFn: ({ signal }) => fetchMessageRequests({ signal }),
    staleTime: 10_000,
  });

  const invalidate = useCallback(() => {
    void queryClient.invalidateQueries({
      queryKey: queryKeys.dmMessageRequests(userId),
    });
    void queryClient.invalidateQueries({
      queryKey: queryKeys.dmInbox(userId, 'all'),
    });
  }, [queryClient, userId]);

  const acceptMutation = useMutation({
    mutationFn: (roomId: number) => acceptMessageRequest(roomId),
    onSuccess: (data) => {
      invalidate();
      router.push(`/dm/${data.room.id}` as never);
    },
  });

  const declineMutation = useMutation({
    mutationFn: (roomId: number) => declineMessageRequest(roomId),
    onSuccess: () => {
      invalidate();
    },
  });

  const busyRoomId =
    acceptMutation.isPending
      ? (acceptMutation.variables as number | undefined)
      : declineMutation.isPending
        ? (declineMutation.variables as number | undefined)
        : undefined;

  const renderItem = useCallback(
    ({ item }: { item: MessageRequestItem }) => {
      const name = item.from_user?.display_name || 'ユーザー';
      const dept = [item.from_user?.department, item.from_user?.grade]
        .filter(Boolean)
        .join(' · ');
      const busy = busyRoomId === item.room_id;
      return (
        <View style={styles.card}>
          <Pressable
            style={styles.rowMain}
            onPress={() => router.push(`/dm/${item.room_id}` as never)}
          >
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {item.from_user?.initial || name.slice(0, 1) || '?'}
              </Text>
            </View>
            <View style={styles.rowBody}>
              <Text style={styles.name}>{name}</Text>
              {item.from_user?.username ? (
                <Text style={styles.meta}>@{item.from_user.username}</Text>
              ) : null}
              {dept ? <Text style={styles.meta}>{dept}</Text> : null}
              <Text style={styles.preview} numberOfLines={2}>
                {item.preview || 'メッセージを確認する'}
              </Text>
            </View>
          </Pressable>
          <View style={styles.actions}>
            <Pressable
              style={[styles.declineBtn, busy && styles.disabled]}
              disabled={busy}
              onPress={() => declineMutation.mutate(item.room_id)}
            >
              <Text style={styles.declineText}>拒否</Text>
            </Pressable>
            <Pressable
              style={[styles.acceptBtn, busy && styles.disabled]}
              disabled={busy}
              onPress={() => acceptMutation.mutate(item.room_id)}
            >
              <Text style={styles.acceptText}>承認</Text>
            </Pressable>
          </View>
        </View>
      );
    },
    [acceptMutation, busyRoomId, declineMutation]
  );

  if (status !== 'authenticated') {
    return (
      <SafeAreaView style={styles.safe} edges={['bottom']}>
        <Stack.Screen options={{ title: 'リクエスト' }} />
        <View style={styles.center}>
          <Text style={styles.emptyTitle}>ログインが必要です</Text>
          <Pressable style={styles.acceptBtn} onPress={() => router.push('/login')}>
            <Text style={styles.acceptText}>ログイン</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const items = requestsQuery.data?.requests ?? [];

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <Stack.Screen options={{ title: 'リクエスト' }} />
      <View style={styles.intro}>
        <Text style={styles.introText}>
          フォローしていないユーザーからのメッセージです。承認すると通常のDMになります。
        </Text>
      </View>

      {requestsQuery.isPending && items.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator color={brand.wine} />
          <Text style={styles.hint}>リクエストを読み込み中…</Text>
        </View>
      ) : requestsQuery.isError && items.length === 0 ? (
        <View style={styles.center}>
          <Text style={styles.error}>読み込めませんでした</Text>
          <Pressable
            style={styles.acceptBtn}
            onPress={() => void requestsQuery.refetch()}
          >
            <Text style={styles.acceptText}>再試行</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={requestsQuery.isRefetching}
              onRefresh={() => void requestsQuery.refetch()}
              tintColor={brand.wine}
            />
          }
          ListEmptyComponent={
            <View style={styles.centerPad}>
              <Text style={styles.emptyTitle}>リクエストはありません</Text>
              <Text style={styles.hint}>
                新しいメッセージリクエストが届くとここに表示されます
              </Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: brand.canvas },
  intro: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: brand.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: brand.border,
  },
  introText: { ...typography.meta, color: brand.muted },
  list: { paddingBottom: spacing.xxl, flexGrow: 1 },
  card: {
    backgroundColor: brand.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: brand.border,
    paddingBottom: spacing.md,
  },
  rowMain: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: radii.pill,
    backgroundColor: brand.wine,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  rowBody: { flex: 1, gap: 2 },
  name: { ...typography.section, color: brand.ink, fontSize: 15 },
  meta: { ...typography.meta, color: brand.muted },
  preview: { ...typography.body, color: brand.ink, fontSize: 13, marginTop: 4 },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  acceptBtn: {
    backgroundColor: brand.wine,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radii.sm,
  },
  acceptText: { color: '#fff', fontWeight: '700' },
  declineBtn: {
    backgroundColor: brand.canvas,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: brand.border,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radii.sm,
  },
  declineText: { color: brand.ink, fontWeight: '700' },
  disabled: { opacity: 0.45 },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    padding: spacing.xl,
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
});
