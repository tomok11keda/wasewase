import { useQuery } from '@tanstack/react-query';
import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useCallback, useDeferredValue, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { brand, featureFlags, radii, spacing, typography } from '@/constants/theme';
import { queryKeys } from '@/src/api/queryKeys';
import { fetchSearch, type SearchTab } from '@/src/api/search';
import { useAuth } from '@/src/auth/AuthProvider';
import type { SearchResultRow } from '@/src/mocks/studentLife';

const TABS: { key: SearchTab; label: string }[] = [
  { key: 'all', label: 'すべて' },
  { key: 'users', label: 'ユーザー・団体' },
  { key: 'latest', label: '投稿' },
  { key: 'products', label: 'フリマ' },
  { key: 'courses', label: '授業' },
];

function resultKey(item: SearchResultRow, index: number): string {
  if (item.kind === 'user' && item.user) return `user-${item.user.id}`;
  if (item.kind === 'organization' && item.organization)
    return `org-${item.organization.id}`;
  if (item.kind === 'post' && item.post) return `post-${item.post.id}`;
  if (item.kind === 'product' && item.product) return `product-${item.product.id}`;
  if (item.kind === 'offering' && item.offering)
    return `offering-${item.offering.id}`;
  return `${item.kind}-${index}`;
}

export default function DiscoverScreen() {
  const { me, status } = useAuth();
  const userId = me?.user?.id ?? null;
  const [draft, setDraft] = useState('');
  const deferredQ = useDeferredValue(draft.trim());
  const [tab, setTab] = useState<SearchTab>('all');

  const searchQuery = useQuery({
    queryKey: queryKeys.search(userId, deferredQ, tab),
    enabled: status !== 'bootstrapping' && deferredQ.length > 0,
    queryFn: ({ signal }) =>
      fetchSearch({ q: deferredQ, tab }, { signal }),
    staleTime: 20_000,
  });

  const results = useMemo(
    () =>
      (searchQuery.data?.results ?? []).filter((row) =>
        ['user', 'organization', 'post', 'product', 'offering'].includes(row.kind)
      ),
    [searchQuery.data]
  );

  const onPressRow = useCallback((item: SearchResultRow) => {
    if (item.kind === 'user' && item.user?.id) {
      router.push(`/users/${item.user.id}`);
      return;
    }
    if (item.kind === 'organization' && item.organization?.slug) {
      router.push(`/organizations/${item.organization.slug}`);
      return;
    }
    if (item.kind === 'post' && item.post?.id) {
      router.push(`/posts/${item.post.id}`);
      return;
    }
    if (item.kind === 'product' && item.product?.id) {
      router.push(`/flea/${item.product.id}`);
      return;
    }
    if (item.kind === 'offering' && item.offering?.id) {
      router.push(`/courses/${item.offering.id}`);
    }
  }, []);

  const renderItem = useCallback(
    ({ item }: { item: SearchResultRow }) => (
      <Pressable
        style={styles.row}
        onPress={() => onPressRow(item)}
        accessibilityRole="button"
      >
        <Text style={styles.kind}>{kindLabel(item.kind)}</Text>
        <Text style={styles.rowTitle} numberOfLines={2}>
          {rowTitle(item)}
        </Text>
        <Text style={styles.rowMeta} numberOfLines={1}>
          {rowMeta(item)}
        </Text>
      </Pressable>
    ),
    [onPressRow]
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Text style={styles.title}>見つける</Text>
          <View style={styles.headerLinks}>
            <Pressable
              onPress={() => router.push('/organizations')}
              accessibilityRole="link"
            >
              <Text style={styles.tradesLink}>団体</Text>
            </Pressable>
            <Pressable
              onPress={() => router.push('/flea/exhibit')}
              accessibilityRole="link"
            >
              <Text style={styles.tradesLink}>出品</Text>
            </Pressable>
            <Pressable
              onPress={() => router.push('/flea/trades')}
              accessibilityRole="link"
            >
              <Text style={styles.tradesLink}>取引</Text>
            </Pressable>
          </View>
        </View>
        <Text style={styles.lead}>
          ユーザー・団体・投稿・フリマ・授業をまとめて検索
        </Text>
        <TextInput
          style={styles.input}
          value={draft}
          onChangeText={setDraft}
          placeholder="キーワードを入力（例: ミクロ、教科書）"
          placeholderTextColor={brand.muted}
          returnKeyType="search"
          autoCorrect={false}
          autoCapitalize="none"
          clearButtonMode="while-editing"
        />
        <View style={styles.tabs}>
          {TABS.map((t) => {
            const active = t.key === tab;
            return (
              <Pressable
                key={t.key}
                style={[styles.tab, active && styles.tabActive]}
                onPress={() => setTab(t.key)}
              >
                <Text style={[styles.tabText, active && styles.tabTextActive]}>
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {!featureFlags.couponsEnabled ? (
          <Text style={styles.flagNote}>
            クーポンタブはパートナー準備中のプレビュー枠です（ビジネス実装なし）。
          </Text>
        ) : null}
      </View>

      {deferredQ.length === 0 ? (
        <View style={styles.emptyWrap}>
          <Text style={styles.empty}>
            検索するとユーザー・団体・投稿・商品・授業が表示されます
          </Text>
          <Text style={styles.hint}>モック例: 「ミクロ」「佐藤」「ハブ」</Text>
        </View>
      ) : searchQuery.isPending ? (
        <View style={styles.emptyWrap}>
          <ActivityIndicator color={brand.wine} />
        </View>
      ) : searchQuery.isError ? (
        <View style={styles.emptyWrap}>
          <Text style={styles.error}>検索に失敗しました</Text>
          <Pressable
            style={styles.retry}
            onPress={() => void searchQuery.refetch()}
          >
            <Text style={styles.retryText}>再試行</Text>
          </Pressable>
        </View>
      ) : (
        <FlashList
          data={results}
          keyExtractor={resultKey}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <Text style={styles.empty}>一致する結果がありません</Text>
          }
        />
      )}
    </SafeAreaView>
  );
}

function kindLabel(kind: string): string {
  switch (kind) {
    case 'user':
      return 'ユーザー';
    case 'organization':
      return '団体';
    case 'post':
      return '投稿';
    case 'product':
      return 'フリマ';
    case 'offering':
      return '授業';
    default:
      return kind;
  }
}

function rowTitle(item: SearchResultRow): string {
  if (item.kind === 'user') return item.user.display_name || item.user.username;
  if (item.kind === 'organization') return item.organization.name;
  if (item.kind === 'post') return item.post.body;
  if (item.kind === 'product') return item.product.name;
  if (item.kind === 'offering') return item.offering.title;
  return '';
}

function rowMeta(item: SearchResultRow): string {
  if (item.kind === 'user') {
    const dept = item.user.department || '';
    return `@${item.user.username}${dept ? ` · ${dept}` : ''}`;
  }
  if (item.kind === 'organization') {
    return `/${item.organization.slug}${item.organization.is_verified ? ' · 認証' : ''}`;
  }
  if (item.kind === 'post') {
    return item.post.author?.display_name || '投稿';
  }
  if (item.kind === 'product') {
    return `¥${item.product.price.toLocaleString('ja-JP')} · ${item.product.seller.display_name}`;
  }
  if (item.kind === 'offering') {
    return `${item.offering.instructor} · ${item.offering.schedule_label}`;
  }
  return '';
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: brand.canvas },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    gap: spacing.sm,
    backgroundColor: brand.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: brand.border,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: { ...typography.title, color: brand.ink },
  headerLinks: { flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
  tradesLink: { ...typography.meta, color: brand.wine, fontWeight: '700' },
  lead: { ...typography.meta, color: brand.muted },
  input: {
    marginTop: spacing.xs,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: brand.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    ...typography.body,
    color: brand.ink,
    backgroundColor: brand.canvas,
  },
  tabs: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  tab: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.sm,
    backgroundColor: brand.canvas,
  },
  tabActive: { backgroundColor: brand.wineSoft },
  tabText: { ...typography.meta, color: brand.muted },
  tabTextActive: { color: brand.wine, fontWeight: '700' },
  flagNote: { ...typography.meta, color: brand.muted, marginTop: spacing.xs },
  list: { paddingBottom: spacing.xxl },
  row: {
    backgroundColor: brand.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: brand.border,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: 4,
  },
  kind: { ...typography.badge, color: brand.wine },
  rowTitle: { ...typography.body, color: brand.ink, fontWeight: '600' },
  rowMeta: { ...typography.meta, color: brand.muted },
  emptyWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.sm,
  },
  empty: {
    ...typography.body,
    color: brand.muted,
    textAlign: 'center',
    padding: spacing.xl,
  },
  hint: { ...typography.meta, color: brand.muted, textAlign: 'center' },
  error: { ...typography.section, color: brand.danger, textAlign: 'center' },
  retry: {
    backgroundColor: brand.wine,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radii.sm,
  },
  retryText: { color: '#fff', fontWeight: '700' },
});
