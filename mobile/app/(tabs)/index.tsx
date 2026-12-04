import { useQuery } from '@tanstack/react-query';
import { FlashList } from '@shopify/flash-list';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FeedPostCard } from '@/components/FeedPostCard';
import { brand, spacing, typography } from '@/constants/theme';
import { fetchMockHomeFeed } from '@/src/mocks/repositories';
import type { MockFeedPost } from '@/src/mocks/types';

export default function HomeScreen() {
  const feedQuery = useQuery({
    queryKey: ['mock', 'home-feed'],
    queryFn: fetchMockHomeFeed,
  });

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.brand}>わせわせ</Text>
        <Text style={styles.sub}>ホーム · FlashList モック</Text>
      </View>
      {feedQuery.isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator color={brand.wine} />
        </View>
      ) : feedQuery.isError ? (
        <View style={styles.center}>
          <Text style={styles.error}>モック読み込みに失敗しました</Text>
        </View>
      ) : (
        <FlashList
          data={feedQuery.data ?? []}
          keyExtractor={(item: MockFeedPost) => String(item.id)}
          renderItem={({ item }) => <FeedPostCard post={item} />}
          contentContainerStyle={styles.list}
          ListHeaderComponent={
            <Text style={styles.banner}>
              本番APIには接続していません（Phase 0）
            </Text>
          }
        />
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
    backgroundColor: brand.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: brand.border,
  },
  brand: { ...typography.title, color: brand.wine },
  sub: { ...typography.meta, color: brand.muted, marginTop: 2 },
  banner: {
    ...typography.meta,
    color: brand.wine,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: brand.wineSoft,
  },
  list: { paddingBottom: spacing.xxl },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  error: { ...typography.body, color: brand.danger },
});
