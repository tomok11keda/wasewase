import { Image, StyleSheet, Text, View } from 'react-native';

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

export function FeedPostCard({ post }: { post: TimelinePost }) {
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
    <View style={styles.card} testID={`feed-post-${post.id}`}>
      <View style={styles.row}>
        {avatarUrl ? (
          <Image source={{ uri: avatarUrl }} style={styles.avatarImage} />
        ) : (
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initial}</Text>
          </View>
        )}
        <View style={styles.meta}>
          <Text style={styles.name} numberOfLines={1}>
            {name}
          </Text>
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
      <Text style={styles.stats}>
        いいね {post.like_count} · コメント {post.comment_count}
      </Text>
    </View>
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
  stats: { ...typography.meta, color: brand.muted, marginTop: spacing.sm },
});
