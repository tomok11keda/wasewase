import { useQuery } from '@tanstack/react-query';
import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import {
  useCallback,
  useDeferredValue,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { brand, radii, spacing, typography } from '@/constants/theme';
import { fetchCoursesDiscover } from '@/src/api/courses';
import { resolveMediaUrl } from '@/src/api/media';
import { queryKeys } from '@/src/api/queryKeys';
import { fetchSearch, type SearchTab } from '@/src/api/search';
import { useAuth } from '@/src/auth/AuthProvider';
import type {
  CourseOfferingCard,
  FleaProductCard,
  SearchResultRow,
} from '@/src/mocks/studentLife';

const TABS: { key: SearchTab; label: string }[] = [
  { key: 'all', label: 'すべて' },
  { key: 'users', label: 'ユーザー・団体' },
  { key: 'latest', label: '投稿' },
  { key: 'products', label: 'フリマ' },
  { key: 'courses', label: '授業' },
];

const GATES: {
  label: string;
  hint: string;
  href: '/(tabs)/courses' | '/(tabs)/flea' | '/organizations' | '/(tabs)/timetable';
}[] = [
  { label: '授業', hint: '履修・口コミ', href: '/(tabs)/courses' },
  { label: 'フリマ', hint: '教科書・ノート', href: '/(tabs)/flea' },
  { label: '団体', hint: 'サークル・新歓', href: '/organizations' },
  { label: '時間割', hint: 'カレンダー', href: '/(tabs)/timetable' },
];

function resultKey(item: SearchResultRow, index: number): string {
  if (item.kind === 'user' && item.user) return `user-${item.user.id}`;
  if (item.kind === 'organization' && item.organization)
    return `org-${item.organization.id}`;
  if (item.kind === 'post' && item.post) return `post-${item.post.id}`;
  if (item.kind === 'product' && item.product) return `product-${item.product.id}`;
  if (item.kind === 'offering' && item.offering)
    return `offering-${item.offering.id}`;
  if (item.kind === 'thread') return `thread-${index}`;
  return `${item.kind}-${index}`;
}

export default function DiscoverScreen() {
  const { me, status } = useAuth();
  const userId = me?.user?.id ?? null;
  const [draft, setDraft] = useState('');
  const deferredQ = useDeferredValue(draft.trim());
  const [tab, setTab] = useState<SearchTab>('all');
  const searching = deferredQ.length > 0;

  const searchQuery = useQuery({
    queryKey: queryKeys.search(userId, deferredQ, tab),
    enabled: status !== 'bootstrapping' && searching,
    queryFn: ({ signal }) =>
      fetchSearch({ q: deferredQ, tab }, { signal }),
    staleTime: 20_000,
  });

  const hubQuery = useQuery({
    queryKey: queryKeys.search(userId, '', 'all'),
    enabled: status !== 'bootstrapping' && !searching,
    queryFn: ({ signal }) => fetchSearch({ q: '', tab: 'all' }, { signal }),
    staleTime: 30_000,
  });

  const coursesHubQuery = useQuery({
    queryKey: queryKeys.coursesDiscover(userId),
    enabled: status !== 'bootstrapping' && !searching,
    queryFn: ({ signal }) => fetchCoursesDiscover({ signal }),
    staleTime: 30_000,
  });

  const results = useMemo(
    () =>
      (searchQuery.data?.results ?? []).filter((row) =>
        ['user', 'organization', 'post', 'product', 'offering', 'thread'].includes(
          row.kind
        )
      ),
    [searchQuery.data]
  );

  const discover = hubQuery.data?.discover;
  const trending = discover?.trending ?? [];
  const discoverProducts = discover?.products ?? [];
  const popularCourses =
    coursesHubQuery.data?.popular?.length
      ? coursesHubQuery.data.popular
      : coursesHubQuery.data?.active ?? [];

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
      return;
    }
    if (item.kind === 'thread') {
      // Community threads: no dedicated RN room yet — send to organizations hub.
      router.push('/organizations');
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
    <SafeAreaView style={styles.safe} edges={[]}>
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
          </View>
        </View>
        <Text style={styles.lead}>
          早稲田生活を検索しつつ、話題の投稿・授業・フリマを発見
        </Text>
        <TextInput
          style={styles.input}
          value={draft}
          onChangeText={setDraft}
          placeholder="キーワード（例: ミクロ、教科書、サークル）"
          placeholderTextColor={brand.muted}
          returnKeyType="search"
          autoCorrect={false}
          autoCapitalize="none"
          clearButtonMode="while-editing"
        />
        {searching ? (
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
        ) : null}
      </View>

      {!searching ? (
        hubQuery.isPending && !hubQuery.data ? (
          <View style={styles.emptyWrap}>
            <ActivityIndicator color={brand.wine} />
          </View>
        ) : hubQuery.isError && !hubQuery.data ? (
          <View style={styles.emptyWrap}>
            <Text style={styles.error}>発見コンテンツを読み込めませんでした</Text>
            <Pressable
              style={styles.retry}
              onPress={() => {
                void hubQuery.refetch();
                void coursesHubQuery.refetch();
              }}
            >
              <Text style={styles.retryText}>再試行</Text>
            </Pressable>
          </View>
        ) : (
          <ScrollView contentContainerStyle={styles.hub}>
            <View style={styles.gates}>
              {GATES.map((g) => (
                <Pressable
                  key={g.label}
                  style={styles.gate}
                  onPress={() => router.push(g.href)}
                  accessibilityRole="button"
                >
                  <Text style={styles.gateLabel}>{g.label}</Text>
                  <Text style={styles.gateHint}>{g.hint}</Text>
                </Pressable>
              ))}
            </View>

            <HubSection
              title="いま話題"
              empty="話題の投稿がまだありません。ホームで投稿してみましょう。"
            >
              {trending.length ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.hScroll}
                >
                  {trending.map((item, index) => (
                    <Pressable
                      key={resultKey(item, index)}
                      style={styles.trendCard}
                      onPress={() => onPressRow(item)}
                    >
                      <Text style={styles.kind}>{kindLabel(item.kind)}</Text>
                      <Text style={styles.trendTitle} numberOfLines={3}>
                        {rowTitle(item)}
                      </Text>
                      <Text style={styles.rowMeta} numberOfLines={1}>
                        {rowMeta(item)}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
              ) : null}
            </HubSection>

            <HubSection
              title="人気の授業"
              empty="授業データがまだありません。授業タブで検索できます。"
              actionLabel="授業へ"
              onAction={() => router.push('/(tabs)/courses')}
            >
              {popularCourses.length ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.hScroll}
                >
                  {popularCourses.map((o) => (
                    <CourseCard
                      key={o.id}
                      offering={o}
                      onPress={() => router.push(`/courses/${o.id}`)}
                    />
                  ))}
                </ScrollView>
              ) : null}
            </HubSection>

            <HubSection
              title="フリマピックアップ"
              empty="出品がまだありません。フリマタブから出品できます。"
              actionLabel="フリマへ"
              onAction={() => router.push('/(tabs)/flea')}
            >
              {discoverProducts.length ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.hScroll}
                >
                  {discoverProducts.map((p) => (
                    <ProductCard
                      key={p.id}
                      product={p}
                      onPress={() => router.push(`/flea/${p.id}`)}
                    />
                  ))}
                </ScrollView>
              ) : null}
            </HubSection>

            <Text style={styles.hubFoot}>
              検索するとユーザー・団体・投稿・商品・授業を横断表示します
            </Text>
          </ScrollView>
        )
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

function HubSection({
  title,
  empty,
  children,
  actionLabel,
  onAction,
}: {
  title: string;
  empty: string;
  children: ReactNode;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const hasKids = Boolean(children);
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {actionLabel && onAction ? (
          <Pressable onPress={onAction} accessibilityRole="link">
            <Text style={styles.sectionAction}>{actionLabel}</Text>
          </Pressable>
        ) : null}
      </View>
      {hasKids ? children : <Text style={styles.sectionEmpty}>{empty}</Text>}
    </View>
  );
}

function CourseCard({
  offering,
  onPress,
}: {
  offering: CourseOfferingCard;
  onPress: () => void;
}) {
  return (
    <Pressable style={styles.courseCard} onPress={onPress}>
      <Text style={styles.courseTitle} numberOfLines={2}>
        {offering.title}
      </Text>
      <Text style={styles.rowMeta} numberOfLines={1}>
        {offering.instructor}
      </Text>
      <Text style={styles.rowMeta} numberOfLines={1}>
        {offering.schedule_label}
      </Text>
    </Pressable>
  );
}

function ProductCard({
  product,
  onPress,
}: {
  product: FleaProductCard;
  onPress: () => void;
}) {
  const uri = resolveMediaUrl(product.image_url);
  return (
    <Pressable style={styles.productCard} onPress={onPress}>
      {uri ? (
        <Image source={{ uri }} style={styles.productImage} />
      ) : (
        <View style={[styles.productImage, styles.productPlaceholder]}>
          <Text style={styles.placeholderText}>No Photo</Text>
        </View>
      )}
      <Text style={styles.productPrice}>
        ¥{Number(product.price).toLocaleString('ja-JP')}
      </Text>
      <Text style={styles.productName} numberOfLines={2}>
        {product.name}
      </Text>
    </Pressable>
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
    case 'thread':
      return 'コミュニティ';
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
  if (item.kind === 'thread') {
    const t = item as SearchResultRow & { thread?: { title?: string; body?: string } };
    return t.thread?.title || t.thread?.body || 'コミュニティ投稿';
  }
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
  hub: { paddingBottom: spacing.xxl, gap: spacing.lg },
  gates: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  gate: {
    width: '47%',
    backgroundColor: brand.surface,
    borderRadius: radii.md,
    padding: spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: brand.border,
    gap: 2,
  },
  gateLabel: { ...typography.section, color: brand.ink, fontWeight: '700' },
  gateHint: { ...typography.meta, color: brand.muted },
  section: { gap: spacing.sm },
  sectionHead: {
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: { ...typography.section, color: brand.ink, fontWeight: '700' },
  sectionAction: { ...typography.meta, color: brand.wine, fontWeight: '700' },
  sectionEmpty: {
    ...typography.meta,
    color: brand.muted,
    paddingHorizontal: spacing.lg,
  },
  hScroll: {
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
  },
  trendCard: {
    width: 200,
    backgroundColor: brand.surface,
    borderRadius: radii.md,
    padding: spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: brand.border,
    gap: 4,
  },
  trendTitle: { ...typography.body, color: brand.ink, fontWeight: '600' },
  courseCard: {
    width: 180,
    backgroundColor: brand.surface,
    borderRadius: radii.md,
    padding: spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: brand.border,
    gap: 4,
  },
  courseTitle: { ...typography.body, color: brand.ink, fontWeight: '700' },
  productCard: {
    width: 140,
    backgroundColor: brand.surface,
    borderRadius: radii.md,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: brand.border,
  },
  productImage: {
    width: '100%',
    aspectRatio: 1,
    backgroundColor: brand.canvas,
  },
  productPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  placeholderText: { ...typography.meta, color: brand.muted },
  productPrice: {
    ...typography.body,
    color: brand.ink,
    fontWeight: '700',
    paddingHorizontal: spacing.sm,
    paddingTop: spacing.xs,
  },
  productName: {
    ...typography.meta,
    color: brand.muted,
    paddingHorizontal: spacing.sm,
    paddingBottom: spacing.sm,
  },
  hubFoot: {
    ...typography.meta,
    color: brand.muted,
    textAlign: 'center',
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.lg,
  },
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
  error: { ...typography.section, color: brand.danger, textAlign: 'center' },
  retry: {
    backgroundColor: brand.wine,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radii.sm,
  },
  retryText: { color: '#fff', fontWeight: '700' },
});
