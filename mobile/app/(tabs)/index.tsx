import { useQuery } from '@tanstack/react-query';
import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FeedPostCard } from '@/components/FeedPostCard';
import { brand, spacing, typography } from '@/constants/theme';
import { useAuth } from '@/src/auth/AuthProvider';
import { fetchHomeTimeline } from '@/src/api/timeline';
import type { MockFeedPost } from '@/src/mocks/types';

export default function HomeScreen() {
  const { status, me, logout } = useAuth();
  const feedQuery = useQuery({
    queryKey: ['home-timeline', status, me?.user?.id ?? null],
    queryFn: async () => {
      const res = await fetchHomeTimeline({ feed: 'all' });
      return res.posts;
    },
  });

  const authLabel =
    status === 'bootstrapping'
      ? 'セッション確認中…'
      : status === 'authenticated' && me?.user
        ? `${me.user.display_name} でログイン中`
        : '未ログイン（モック認証）';

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.brand}>わせわせ</Text>
        <Text style={styles.sub}>ホーム · FlashList モック</Text>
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
              本番APIには接続していません（Phase 1 · 認証モック）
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
  list: { paddingBottom: spacing.xxl },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  error: { ...typography.body, color: brand.danger },
});
