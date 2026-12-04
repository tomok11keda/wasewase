import { useInfiniteQuery } from '@tanstack/react-query';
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
import {
  dedupeTimelinePosts,
  fetchHomeTimeline,
  timelinePostKey,
} from '@/src/api/timeline';
import type { TimelinePost } from '@/src/api/timelineTypes';
import { useAuth } from '@/src/auth/AuthProvider';
import { DevDiagnostics } from '@/src/dev/DevDiagnostics';

export default function HomeScreen() {
  const { status, me, logout } = useAuth();
  const userId = me?.user?.id ?? null;
  const requestCountRef = useRef(0);

  const feedQuery = useInfiniteQuery({
    queryKey: ['home-timeline', 'all', userId, status],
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

  const onEndReached = useCallback(() => {
    if (feedQuery.hasNextPage && !feedQuery.isFetchingNextPage) {
      void feedQuery.fetchNextPage();
    }
  }, [feedQuery]);

  const onRefresh = useCallback(() => {
    void feedQuery.refetch();
  }, [feedQuery]);

  const renderItem = useCallback(
    ({ item }: { item: TimelinePost }) => <FeedPostCard post={item} />,
    []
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

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.brand}>わせわせ</Text>
        <Text style={styles.sub}>ホーム · FlashList</Text>
        <Text style={styles.authMeta}>{authLabel}</Text>
        <View style={styles.authRow}>
          {status === 'authenticated' ? (
            <Pressable onPress={() => void logout()} style={styles.authBtn}>
              <Text style={styles.authBtnText}>ログアウト</Text>
            </Pressable>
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
  brand: { ...typography.title, color: brand.wine },
  sub: { ...typography.meta, color: brand.muted, marginTop: 2 },
  authMeta: { ...typography.meta, color: brand.ink, marginTop: spacing.sm },
  authRow: { flexDirection: 'row', marginTop: spacing.sm },
  authBtn: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: 8,
    backgroundColor: brand.wineSoft,
  },
  authBtnText: { ...typography.meta, color: brand.wine, fontWeight: '600' },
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
