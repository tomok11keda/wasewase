import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FeedPostCard } from '@/components/FeedPostCard';
import { brand, radii, spacing, typography } from '@/constants/theme';
import { patchPostInHomeCache } from '@/src/api/cacheUpdates';
import type { TimelineComment } from '@/src/api/contracts';
import { queryKeys } from '@/src/api/queryKeys';
import {
  addComment,
  deletePost,
  fetchPostDetail,
  toggleBookmark,
  toggleLike,
} from '@/src/api/timelineActions';
import { useAuth } from '@/src/auth/AuthProvider';

export default function PostDetailScreen() {
  const rawId = useLocalSearchParams<{ id: string }>().id;
  const postId = Number(rawId);
  const { me, status } = useAuth();
  const userId = me?.user?.id ?? null;
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<TimelineComment | null>(null);

  const detailQuery = useQuery({
    queryKey: queryKeys.postDetail(postId, userId),
    enabled: Number.isFinite(postId) && postId > 0 && status !== 'bootstrapping',
    queryFn: ({ signal }) => fetchPostDetail(postId, { signal }),
    staleTime: 15_000,
  });

  const post = detailQuery.data;

  const likeMutation = useMutation({
    mutationFn: () => toggleLike(postId),
    onMutate: async () => {
      await queryClient.cancelQueries({
        queryKey: queryKeys.postDetail(postId, userId),
      });
      const prev = queryClient.getQueryData(queryKeys.postDetail(postId, userId));
      if (post) {
        const nextLiked = !post.user_has_liked;
        const nextCount = nextLiked
          ? post.like_count + 1
          : Math.max(0, post.like_count - 1);
        queryClient.setQueryData(queryKeys.postDetail(postId, userId), {
          ...post,
          user_has_liked: nextLiked,
          like_count: nextCount,
        });
        patchPostInHomeCache(queryClient, userId, postId, {
          user_has_liked: nextLiked,
          like_count: nextCount,
        });
      }
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) {
        queryClient.setQueryData(queryKeys.postDetail(postId, userId), ctx.prev);
      }
    },
    onSuccess: (result) => {
      queryClient.setQueryData(queryKeys.postDetail(postId, userId), (old: typeof post) =>
        old
          ? {
              ...old,
              user_has_liked: result.liked,
              like_count: result.like_count,
            }
          : old
      );
      patchPostInHomeCache(queryClient, userId, postId, {
        user_has_liked: result.liked,
        like_count: result.like_count,
      });
    },
  });

  const commentMutation = useMutation({
    mutationFn: () => addComment(postId, draft, replyTo?.id ?? null),
    onSuccess: (result) => {
      setDraft('');
      setReplyTo(null);
      queryClient.setQueryData(queryKeys.postDetail(postId, userId), (old: typeof post) => {
        if (!old) return old;
        return {
          ...old,
          comments: [...(old.comments ?? []), result.comment],
          comment_count: result.comment_count,
        };
      });
      patchPostInHomeCache(queryClient, userId, postId, {
        comment_count: result.comment_count,
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => deletePost(postId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['home-timeline'] });
      await queryClient.invalidateQueries({ queryKey: ['profile-posts'] });
      queryClient.removeQueries({
        queryKey: queryKeys.postDetail(postId, userId),
      });
      router.back();
    },
    onError: (err) => {
      Alert.alert(
        '削除できませんでした',
        err instanceof Error ? err.message : 'もう一度お試しください'
      );
    },
  });

  const bookmarkMutation = useMutation({
    mutationFn: () => toggleBookmark(postId),
    onMutate: async () => {
      await queryClient.cancelQueries({
        queryKey: queryKeys.postDetail(postId, userId),
      });
      const prev = queryClient.getQueryData(queryKeys.postDetail(postId, userId));
      if (post) {
        const next = !post.user_has_bookmarked;
        queryClient.setQueryData(queryKeys.postDetail(postId, userId), {
          ...post,
          user_has_bookmarked: next,
        });
        patchPostInHomeCache(queryClient, userId, postId, {
          user_has_bookmarked: next,
        });
      }
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) {
        queryClient.setQueryData(queryKeys.postDetail(postId, userId), ctx.prev);
      }
    },
    onSuccess: (result) => {
      queryClient.setQueryData(queryKeys.postDetail(postId, userId), (old: typeof post) =>
        old ? { ...old, user_has_bookmarked: result.bookmarked } : old
      );
      patchPostInHomeCache(queryClient, userId, postId, {
        user_has_bookmarked: result.bookmarked,
      });
    },
  });

  const comments = useMemo(
    () => (post?.comments ?? []).filter((c) => !c.is_deleted),
    [post?.comments]
  );

  const goAuthor = useCallback(() => {
    const id = post?.author?.id;
    if (id) router.push(`/users/${id}`);
  }, [post?.author?.id]);

  const confirmDelete = useCallback(() => {
    Alert.alert('投稿を削除', 'この投稿を削除しますか？', [
      { text: 'キャンセル', style: 'cancel' },
      {
        text: '削除',
        style: 'destructive',
        onPress: () => deleteMutation.mutate(),
      },
    ]);
  }, [deleteMutation]);

  if (!Number.isFinite(postId) || postId <= 0) {
    return (
      <SafeAreaView style={styles.safe}>
        <Text style={styles.error}>投稿IDが不正です</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={88}
      >
        {detailQuery.isPending && !post ? (
          <View style={styles.center}>
            <ActivityIndicator color={brand.wine} />
          </View>
        ) : detailQuery.isError && !post ? (
          <View style={styles.center}>
            <Text style={styles.error}>投稿を読み込めませんでした</Text>
            <Pressable
              style={styles.retry}
              onPress={() => void detailQuery.refetch()}
            >
              <Text style={styles.retryText}>再試行</Text>
            </Pressable>
          </View>
        ) : post ? (
          <FlatList
            data={comments}
            keyExtractor={(item) => String(item.id)}
            ListHeaderComponent={
              <View>
                <FeedPostCard
                  post={post}
                  onPressAuthor={goAuthor}
                  onPressLike={() => {
                    if (status !== 'authenticated') {
                      router.push('/login');
                      return;
                    }
                    likeMutation.mutate();
                  }}
                  onPressBookmark={() => {
                    if (status !== 'authenticated') {
                      router.push('/login');
                      return;
                    }
                    bookmarkMutation.mutate();
                  }}
                  onPressQuote={() => {
                    if (status !== 'authenticated') {
                      router.push('/login');
                      return;
                    }
                    router.push(`/compose?quote=${postId}`);
                  }}
                  likePending={likeMutation.isPending}
                  bookmarkPending={bookmarkMutation.isPending}
                />
                {post.can_delete ? (
                  <Pressable
                    style={styles.deleteBtn}
                    onPress={confirmDelete}
                    disabled={deleteMutation.isPending}
                    accessibilityRole="button"
                    accessibilityLabel="投稿を削除"
                  >
                    <Text style={styles.deleteText}>
                      {deleteMutation.isPending ? '削除中…' : '投稿を削除'}
                    </Text>
                  </Pressable>
                ) : null}
                <Text style={styles.section}>返信 {comments.length}</Text>
              </View>
            }
            renderItem={({ item }) => (
              <Pressable
                style={styles.comment}
                onPress={() => setReplyTo(item)}
                accessibilityRole="button"
                accessibilityLabel="この返信にリプライ"
              >
                <Text style={styles.commentAuthor}>
                  {item.author?.display_name || 'ユーザー'}
                  {item.author?.username ? ` · @${item.author.username}` : ''}
                </Text>
                <Text style={styles.commentBody}>{item.body}</Text>
                {item.parent_comment_id ? (
                  <Text style={styles.replyMeta}>返信先 #{item.parent_comment_id}</Text>
                ) : null}
              </Pressable>
            )}
            ListEmptyComponent={
              <Text style={styles.empty}>まだ返信はありません</Text>
            }
            contentContainerStyle={styles.list}
          />
        ) : null}

        <View style={styles.composer}>
          {replyTo ? (
            <View style={styles.replyBanner}>
              <Text style={styles.replyBannerText} numberOfLines={1}>
                @{replyTo.author?.username || 'user'} へ返信
              </Text>
              <Pressable onPress={() => setReplyTo(null)}>
                <Text style={styles.replyCancel}>取消</Text>
              </Pressable>
            </View>
          ) : null}
          <View style={styles.composerRow}>
            <TextInput
              style={styles.input}
              placeholder={
                status === 'authenticated'
                  ? '返信を書く…'
                  : 'ログインして返信'
              }
              placeholderTextColor={brand.muted}
              value={draft}
              onChangeText={setDraft}
              editable={status === 'authenticated' && !commentMutation.isPending}
              multiline
            />
            <Pressable
              style={[
                styles.send,
                (!draft.trim() || commentMutation.isPending) && styles.sendDisabled,
              ]}
              disabled={!draft.trim() || commentMutation.isPending}
              onPress={() => {
                if (status !== 'authenticated') {
                  router.push('/login');
                  return;
                }
                commentMutation.mutate();
              }}
            >
              <Text style={styles.sendText}>送信</Text>
            </Pressable>
          </View>
          {commentMutation.isError ? (
            <Text style={styles.composerError}>
              {commentMutation.error instanceof Error
                ? commentMutation.error.message
                : '送信に失敗しました'}
            </Text>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: brand.canvas },
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  list: { paddingBottom: spacing.xl },
  deleteBtn: {
    alignSelf: 'flex-end',
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
  },
  deleteText: { ...typography.meta, color: brand.danger, fontWeight: '700' },
  section: {
    ...typography.meta,
    color: brand.muted,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: brand.wineSoft,
  },
  comment: {
    backgroundColor: brand.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: brand.border,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  commentAuthor: { ...typography.meta, color: brand.muted, fontWeight: '700' },
  commentBody: { ...typography.body, color: brand.ink, marginTop: 4 },
  replyMeta: { ...typography.meta, color: brand.wine, marginTop: 4 },
  empty: {
    ...typography.meta,
    color: brand.muted,
    textAlign: 'center',
    paddingVertical: spacing.xl,
  },
  composer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: brand.border,
    backgroundColor: brand.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  replyBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  replyBannerText: { ...typography.meta, color: brand.wine, flex: 1 },
  replyCancel: { ...typography.meta, color: brand.muted },
  composerRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  input: {
    flex: 1,
    minHeight: 40,
    maxHeight: 120,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: brand.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    ...typography.body,
    color: brand.ink,
    backgroundColor: brand.canvas,
  },
  send: {
    backgroundColor: brand.wine,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  sendDisabled: { opacity: 0.4 },
  sendText: { ...typography.meta, color: '#fff', fontWeight: '700' },
  composerError: { ...typography.meta, color: brand.danger, marginTop: 4 },
  error: { ...typography.section, color: brand.danger, textAlign: 'center' },
  retry: {
    backgroundColor: brand.wine,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radii.sm,
  },
  retryText: { color: '#fff', fontWeight: '700' },
});
