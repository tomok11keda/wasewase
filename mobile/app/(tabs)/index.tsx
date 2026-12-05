import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useCallback, useMemo, useRef } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FeedPostCard } from '@/components/FeedPostCard';
import { FeedSkeleton } from '@/components/FeedSkeleton';
import { brand, spacing, typography } from '@/constants/theme';
import { apiConfig } from '@/src/api/config';
import { patchPostInHomeCache } from '@/src/api/cacheUpdates';
import { fetchNotificationsUnread } from '@/src/api/notifications';
import { queryKeys } from '@/src/api/queryKeys';
import {
  dedupeTimelinePosts,
  fetchHomeTimeline,
  timelinePostKey,
} from '@/src/api/timeline';
import { toggleLike } from '@/src/api/timelineActions';
import type { TimelinePost } from '@/src/api/timelineTypes';
import { useAuth } from '@/src/auth/AuthProvider';
import { DevDiagnostics } from '@/src/dev/DevDiagnostics';

export default function HomeScreen() {
  const { status, me, logout } = useAuth();
  const userId = me?.user?.id ?? null;
  const requestCountRef = useRef(0);
  const queryClient = useQueryClient();
  const likingIdRef = useRef<number | null>(null);

  const notifUnreadQuery = useQuery({
    queryKey: queryKeys.notifUnread(userId),
    enabled: status === 'authenticated',
    queryFn: async ({ signal }) => {
      const data = await fetchNotificationsUnread({ signal });
      return data.unread_count;
    },
    staleTime: 20_000,
  });
  const notifUnread = notifUnreadQuery.data ?? 0;

  const feedQuery = useInfiniteQuery({
    queryKey: queryKeys.homeTimeline(userId, 'all'),
    enabled: status !== 'bootstrapping',
    initialPageParam: 0,
    queryFn: async ({ pageParam, signal }) => {
      requestCountRef.current += 1;
      return fetchHomeTimeline(
        { feed: 'all', sort: 'recommended', offset: pageParam },
        { signal }
      );
    },
    getNextPageParam: (last) =>
      last.has_more ? last.next_offset : undefined,
    staleTime: 30_000,
  });

  const posts = useMemo(() => {
    const flat = feedQuery.data?.pages.flatMap((p) => p.posts) ?? [];
    return dedupeTimelinePosts(flat);
  }, [feedQuery.data]);

  const likeMutation = useMutation({
    mutationFn: (post: TimelinePost) => toggleLike(post.id),
    onMutate: async (post) => {
      likingIdRef.current = post.id;
      const nextLiked = !post.user_has_liked;
      const nextCount = nextLiked
        ? post.like_count + 1
        : Math.max(0, post.like_count - 1);
      patchPostInHomeCache(queryClient, userId, post.id, {
        user_has_liked: nextLiked,
        like_count: nextCount,
      });
      return { postId: post.id, prevLiked: post.user_has_liked, prevCount: post.like_count };
    },
    onError: (_err, _post, ctx) => {
      if (!ctx) return;
      patchPostInHomeCache(queryClient, userId, ctx.postId, {
        user_has_liked: ctx.prevLiked,
        like_count: ctx.prevCount,
      });
    },
    onSuccess: (result, post) => {
      patchPostInHomeCache(queryClient, userId, post.id, {
        user_has_liked: result.liked,
        like_count: result.like_count,
      });
    },
    onSettled: () => {
      likingIdRef.current = null;
    },
  });

  const onEndReached = useCallback(() => {
    if (feedQuery.hasNextPage && !feedQuery.isFetchingNextPage) {
      void feedQuery.fetchNextPage();
    }
  }, [feedQuery]);

  const onRefresh = useCallback(() => {
    void feedQuery.refetch();
  }, [feedQuery]);

  const renderItem = useCallback(
    ({ item }: { item: TimelinePost }) => (
      <FeedPostCard
        post={item}
        onPressPost={(p) => router.push(`/posts/${p.id}`)}
        onPressAuthor={(p) => {
          if (p.author?.id) router.push(`/users/${p.author.id}`);
        }}
        onPressLike={(p) => {
          if (status !== 'authenticated') {
            router.push('/login');
            return;
          }
          likeMutation.mutate(p);
        }}
        likePending={likeMutation.isPending && likingIdRef.current === item.id}
      />
    ),
    [likeMutation, status]
  );

  const authLabel =
    status === 'bootstrapping'
      ? 'セッション確認中…'
      : status === 'authenticated' && me?.user
        ? `${me.user.display_name} でログイン中`
        : '未ログイン';

  const modeLabel = apiConfig.useNativeAuthMock
    ? 'モック feed（本番遮断）'
    : apiConfig.allowLiveNetwork
      ? `local API ${apiConfig.apiBaseUrl}`
      : 'ライブ無効';

  let body;
  if (status === 'bootstrapping' || (feedQuery.isPending && posts.length === 0)) {
    body = <FeedSkeleton rows={5} />;
  } else if (feedQuery.isError && posts.length === 0) {
    body = (
      <View style={styles.center}>
        <Text style={styles.error}>タイムラインを読み込めませんでした</Text>
        <Text style={styles.hint}>
          {feedQuery.error instanceof Error
            ? feedQuery.error.message
            : 'ネットワークを確認してください'}
        </Text>
        <Pressable style={styles.retry} onPress={() => void feedQuery.refetch()}>
          <Text style={styles.retryText}>再試行</Text>
        </Pressable>
      </View>
    );
  } else if (posts.length === 0) {
    body = (
      <View style={styles.center}>
        <Text style={styles.emptyTitle}>まだ投稿がありません</Text>
        <Text style={styles.hint}>新しい投稿が届くとここに表示されます</Text>
      </View>
    );
  } else {
    body = (
      <FlashList
        data={posts}
        keyExtractor={timelinePostKey}
        renderItem={renderItem}
        onEndReached={onEndReached}
        onEndReachedThreshold={0.6}
        refreshControl={
          <RefreshControl
            refreshing={feedQuery.isRefetching && !feedQuery.isFetchingNextPage}
            onRefresh={onRefresh}
            tintColor={brand.wine}
          />
        }
        ListHeaderComponent={
          <Text style={styles.banner}>
            {modeLabel} · req {requestCountRef.current} · {posts.length} posts
          </Text>
        }
        ListFooterComponent={
          feedQuery.isFetchingNextPage ? (
            <View style={styles.footer}>
              <ActivityIndicator color={brand.wine} />
            </View>
          ) : !feedQuery.hasNextPage ? (
            <Text style={styles.footerDone}>これ以上ありません</Text>
          ) : null
        }
        contentContainerStyle={styles.list}
        drawDistance={250}
      />
    );
  }

  const openCompose = useCallback(() => {
    if (status !== 'authenticated') {
      router.push('/login');
      return;
    }
    router.push('/compose');
  }, [status]);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <View style={styles.headerTitles}>
            <Text style={styles.brand}>わせわせ</Text>
            <Text style={styles.sub}>ホーム · FlashList</Text>
          </View>
          <View style={styles.headerActions}>
            <Pressable
              onPress={() => {
                if (status !== 'authenticated') {
                  router.push('/login');
                  return;
                }
                router.push('/notifications');
              }}
              style={styles.headerIconBtn}
              accessibilityRole="button"
              accessibilityLabel="通知"
            >
              <Text style={styles.headerIconText}>通知</Text>
              {notifUnread > 0 ? (
                <View style={styles.headerBadge}>
                  <Text style={styles.headerBadgeText}>
                    {notifUnread > 99 ? '99+' : notifUnread}
                  </Text>
                </View>
              ) : null}
            </Pressable>
            <Pressable
              onPress={() => {
                if (status !== 'authenticated') {
                  router.push('/login');
                  return;
                }
                router.push('/dm');
              }}
              style={styles.headerIconBtn}
              accessibilityRole="button"
              accessibilityLabel="メッセージ"
            >
              <Text style={styles.headerIconText}>DM</Text>
            </Pressable>
            <Pressable
              onPress={openCompose}
              style={styles.composeHeaderBtn}
              accessibilityRole="button"
              accessibilityLabel="投稿する"
            >
              <Text style={styles.composeHeaderText}>投稿</Text>
            </Pressable>
          </View>
        </View>
        <Text style={styles.authMeta}>{authLabel}</Text>
        <View style={styles.authRow}>
          {status === 'authenticated' ? (
            <>
              <Pressable
                onPress={() => router.push('/settings')}
                style={styles.authBtn}
              >
                <Text style={styles.authBtnText}>設定</Text>
              </Pressable>
              <Pressable onPress={() => void logout()} style={styles.authBtn}>
                <Text style={styles.authBtnText}>ログアウト</Text>
              </Pressable>
            </>
          ) : (
            <Pressable
              onPress={() => router.push('/login')}
              style={styles.authBtn}
            >
              <Text style={styles.authBtnText}>ログイン</Text>
            </Pressable>
          )}
        </View>
      </View>
      {body}
      <Pressable
        style={styles.fab}
        onPress={openCompose}
        accessibilityRole="button"
        accessibilityLabel="新規投稿"
      >
        <Text style={styles.fabText}>＋</Text>
      </Pressable>
      <DevDiagnostics
        requestCount={requestCountRef.current}
        postCount={posts.length}
        authStatus={status}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: brand.canvas },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    backgroundColor: brand.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: brand.border,
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  headerTitles: { flex: 1 },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  headerIconBtn: {
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs + 2,
    borderRadius: 8,
    backgroundColor: brand.wineSoft,
    position: 'relative',
  },
  headerIconText: { ...typography.meta, color: brand.wine, fontWeight: '700' },
  headerBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 16,
    paddingHorizontal: 4,
    borderRadius: 8,
    backgroundColor: brand.wine,
    alignItems: 'center',
  },
  headerBadgeText: { ...typography.badge, color: '#fff', fontSize: 9 },
  brand: { ...typography.title, color: brand.wine },
  sub: { ...typography.meta, color: brand.muted, marginTop: 2 },
  composeHeaderBtn: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: 8,
    backgroundColor: brand.wine,
  },
  composeHeaderText: { ...typography.meta, color: '#fff', fontWeight: '700' },
  authMeta: { ...typography.meta, color: brand.ink, marginTop: spacing.sm },
  authRow: { flexDirection: 'row', marginTop: spacing.sm },
  authBtn: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: 8,
    backgroundColor: brand.wineSoft,
  },
  authBtnText: { ...typography.meta, color: brand.wine, fontWeight: '600' },
  fab: {
    position: 'absolute',
    right: spacing.lg,
    bottom: spacing.xl,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: brand.wine,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
  },
  fabText: { color: '#fff', fontSize: 28, fontWeight: '600', marginTop: -2 },
  banner: {
    ...typography.meta,
    color: brand.wine,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: brand.wineSoft,
  },
  list: { paddingBottom: spacing.xxl, flexGrow: 1 },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    gap: spacing.sm,
  },
  error: { ...typography.section, color: brand.danger, textAlign: 'center' },
  emptyTitle: { ...typography.section, color: brand.ink, textAlign: 'center' },
  hint: { ...typography.meta, color: brand.muted, textAlign: 'center' },
  retry: {
    marginTop: spacing.md,
    backgroundColor: brand.wine,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: 8,
  },
  retryText: { ...typography.body, color: '#fff', fontWeight: '700' },
  footer: { paddingVertical: spacing.lg, alignItems: 'center' },
  footerDone: {
    ...typography.meta,
    color: brand.muted,
    textAlign: 'center',
    paddingVertical: spacing.lg,
  },
});
