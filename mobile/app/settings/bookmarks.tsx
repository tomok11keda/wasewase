import { FlashList } from '@shopify/flash-list';
import { useQuery } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FeedPostCard } from '@/components/FeedPostCard';
import { brand, radii, spacing, typography } from '@/constants/theme';
import { fetchProfileBookmarks } from '@/src/api/profile';
import { queryKeys } from '@/src/api/queryKeys';
import { timelinePostKey } from '@/src/api/timeline';
import type { TimelinePost } from '@/src/api/timelineTypes';
import { useAuth } from '@/src/auth/AuthProvider';

export default function BookmarksScreen() {
  const { status, me } = useAuth();
  const userId = me?.user?.id ?? null;

  const bookmarksQuery = useQuery({
    queryKey: queryKeys.profileBookmarks(userId ?? 0, userId),
    enabled: status === 'authenticated' && userId != null,
    queryFn: ({ signal }) => fetchProfileBookmarks(userId!, { signal }),
    staleTime: 20_000,
  });

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <Stack.Screen options={{ title: 'ブックマーク' }} />
      {status !== 'authenticated' ? (
        <View style={styles.center}>
          <Text style={styles.hint}>ログインが必要です</Text>
          <Pressable style={styles.btn} onPress={() => router.push('/login')}>
            <Text style={styles.btnText}>ログイン</Text>
          </Pressable>
        </View>
      ) : bookmarksQuery.isPending ? (
        <View style={styles.center}>
          <ActivityIndicator color={brand.wine} />
        </View>
      ) : bookmarksQuery.isError ? (
        <View style={styles.center}>
          <Text style={styles.error}>読み込みに失敗しました</Text>
          <Pressable style={styles.btn} onPress={() => void bookmarksQuery.refetch()}>
            <Text style={styles.btnText}>再試行</Text>
          </Pressable>
        </View>
      ) : (
        <FlashList
          data={bookmarksQuery.data ?? []}
          keyExtractor={timelinePostKey}
          ListEmptyComponent={
            <Text style={styles.empty}>ブックマークはまだありません</Text>
          }
          renderItem={({ item }: { item: TimelinePost }) => (
            <FeedPostCard
              post={item}
              onPressPost={(p) => router.push(`/posts/${p.id}`)}
              onPressAuthor={(p) => {
                if (p.author?.id) router.push(`/users/${p.author.id}`);
              }}
            />
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: brand.canvas },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    padding: spacing.lg,
  },
  hint: { ...typography.body, color: brand.muted },
  error: { ...typography.body, color: brand.danger },
  empty: {
    ...typography.body,
    color: brand.muted,
    textAlign: 'center',
    padding: spacing.xl,
  },
  btn: {
    backgroundColor: brand.wine,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
  },
  btnText: { color: '#fff', fontWeight: '700' },
});
