import { StyleSheet, Text, View } from 'react-native';

import { brand, radii, spacing, typography } from '@/constants/theme';
import type { MockFeedPost } from '@/src/mocks/types';

export function FeedPostCard({ post }: { post: MockFeedPost }) {
  return (
    <View style={styles.card} testID={`feed-post-${post.id}`}>
      <View style={styles.row}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{post.author.initial}</Text>
        </View>
        <View style={styles.meta}>
          <Text style={styles.name}>{post.author.displayName}</Text>
          <Text style={styles.handle}>
            @{post.author.handle} · {post.createdAtLabel}
          </Text>
        </View>
      </View>
      <Text style={styles.body}>{post.body}</Text>
      <Text style={styles.stats}>
        いいね {post.likeCount} · コメント {post.commentCount}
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
  avatarText: { color: '#fff', fontWeight: '700' },
  meta: { flex: 1, justifyContent: 'center' },
  name: { ...typography.body, fontWeight: '700', color: brand.ink },
  handle: { ...typography.meta, color: brand.muted, marginTop: 2 },
  body: { ...typography.body, color: brand.ink },
  stats: { ...typography.meta, color: brand.muted, marginTop: spacing.sm },
});
