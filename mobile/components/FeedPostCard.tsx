import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { brand, radii, spacing, typography } from '@/constants/theme';
import type { TimelinePost } from '@/src/api/timelineTypes';

function formatCreatedAt(iso: string): string {
  if (!iso) return '';
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return iso;
  const diffSec = Math.max(0, Math.round((Date.now() - t) / 1000));
  if (diffSec < 60) return `${diffSec}秒前`;
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}分前`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}時間前`;
  return `${Math.floor(diffSec / 86400)}日前`;
}

type Props = {
  post: TimelinePost;
  onPressPost?: (post: TimelinePost) => void;
  onPressAuthor?: (post: TimelinePost) => void;
  onPressLike?: (post: TimelinePost) => void;
  onPressBookmark?: (post: TimelinePost) => void;
  onPressQuote?: (post: TimelinePost) => void;
  likePending?: boolean;
  bookmarkPending?: boolean;
};

export function FeedPostCard({
  post,
  onPressPost,
  onPressAuthor,
  onPressLike,
  onPressBookmark,
  onPressQuote,
  likePending = false,
  bookmarkPending = false,
}: Props) {
  const author = post.author;
  const name =
    author?.display_name ||
    post.organization?.name ||
    author?.username ||
    'ユーザー';
  const handle = author?.username ? `@${author.username}` : '';
  const initial = author?.initial || name.slice(0, 1) || '?';
  const avatarUrl = author?.avatar_url || post.organization?.avatar_url || '';

  return (
    <Pressable
      style={styles.card}
      testID={`feed-post-${post.id}`}
      onPress={() => onPressPost?.(post)}
      accessibilityRole="button"
      accessibilityLabel={`${name}の投稿`}
    >
      <View style={styles.row}>
        <Pressable
          onPress={(e) => {
            e.stopPropagation?.();
            onPressAuthor?.(post);
          }}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={`${name}のプロフィール`}
        >
          {avatarUrl ? (
            <Image source={{ uri: avatarUrl }} style={styles.avatarImage} />
          ) : (
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{initial}</Text>
            </View>
          )}
        </Pressable>
        <View style={styles.meta}>
          <Pressable
            onPress={(e) => {
              e.stopPropagation?.();
              onPressAuthor?.(post);
            }}
          >
            <Text style={styles.name} numberOfLines={1}>
              {name}
            </Text>
          </Pressable>
          <Text style={styles.handle} numberOfLines={1}>
            {[handle, formatCreatedAt(post.created_at)].filter(Boolean).join(' · ')}
          </Text>
        </View>
      </View>
      {post.body ? <Text style={styles.body}>{post.body}</Text> : null}
      {post.image_url ? (
        <Image
          source={{ uri: post.image_url }}
          style={styles.image}
          resizeMode="cover"
        />
      ) : null}
      {(post.course_name || post.faculty) && (
        <Text style={styles.course} numberOfLines={1}>
          {[post.course_name, post.faculty].filter(Boolean).join(' · ')}
        </Text>
      )}
      <View style={styles.actions}>
        <Pressable
          style={[styles.actionBtn, post.user_has_liked && styles.actionLiked]}
          disabled={likePending || !onPressLike}
          onPress={(e) => {
            e.stopPropagation?.();
            onPressLike?.(post);
          }}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={post.user_has_liked ? 'いいね解除' : 'いいね'}
        >
          <Text
            style={[
              styles.actionText,
              post.user_has_liked && styles.actionTextLiked,
            ]}
          >
            {post.user_has_liked ? '♥' : '♡'} {post.like_count}
          </Text>
        </Pressable>
        <Text style={styles.stats}>💬 {post.comment_count}</Text>
        {onPressBookmark ? (
          <Pressable
            style={[
              styles.actionBtn,
              post.user_has_bookmarked && styles.actionLiked,
            ]}
            disabled={bookmarkPending}
            onPress={(e) => {
              e.stopPropagation?.();
              onPressBookmark(post);
            }}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={
              post.user_has_bookmarked ? 'ブックマーク解除' : 'ブックマーク'
            }
          >
            <Text
              style={[
                styles.actionText,
                post.user_has_bookmarked && styles.actionTextLiked,
              ]}
            >
              {post.user_has_bookmarked ? '★' : '☆'}
            </Text>
          </Pressable>
        ) : null}
        {onPressQuote ? (
          <Pressable
            style={styles.actionBtn}
            onPress={(e) => {
              e.stopPropagation?.();
              onPressQuote(post);
            }}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="引用する"
          >
            <Text style={styles.actionText}>引用</Text>
          </Pressable>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: brand.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: brand.border,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  row: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.sm },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: radii.pill,
    backgroundColor: brand.wine,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImage: {
    width: 40,
    height: 40,
    borderRadius: radii.pill,
    backgroundColor: brand.wineSoft,
  },
  avatarText: { color: '#fff', fontWeight: '700' },
  meta: { flex: 1, justifyContent: 'center' },
  name: { ...typography.body, fontWeight: '700', color: brand.ink },
  handle: { ...typography.meta, color: brand.muted, marginTop: 2 },
  body: { ...typography.body, color: brand.ink },
  image: {
    marginTop: spacing.sm,
    width: '100%',
    height: 200,
    borderRadius: radii.md,
    backgroundColor: brand.wineSoft,
  },
  course: { ...typography.meta, color: brand.muted, marginTop: spacing.sm },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    marginTop: spacing.sm,
  },
  actionBtn: {
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.sm,
  },
  actionLiked: { backgroundColor: brand.wineSoft },
  actionText: { ...typography.meta, color: brand.muted, fontWeight: '600' },
  actionTextLiked: { color: brand.wine },
  stats: { ...typography.meta, color: brand.muted },
});
