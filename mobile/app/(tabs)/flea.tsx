import { useQuery } from '@tanstack/react-query';
import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useCallback, useDeferredValue, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { brand, radii, spacing, typography } from '@/constants/theme';
import { fetchFleaList, type FleaProductCard } from '@/src/api/flea';
import { resolveMediaUrl } from '@/src/api/media';
import { queryKeys } from '@/src/api/queryKeys';
import { useAuth } from '@/src/auth/AuthProvider';

/**
 * Production-parity 5th tab: フリマ — photo-first 2-column grid.
 */
export default function FleaTabScreen() {
  const { me, status } = useAuth();
  const userId = me?.user?.id ?? null;
  const [draft, setDraft] = useState('');
  const deferredQ = useDeferredValue(draft.trim());
  const { width } = useWindowDimensions();
  const gap = spacing.sm;
  const pad = spacing.md;
  const colW = Math.floor((width - pad * 2 - gap) / 2);

  const listQuery = useQuery({
    queryKey: queryKeys.fleaList(userId, deferredQ),
    enabled: status !== 'bootstrapping',
    queryFn: ({ signal }) =>
      fetchFleaList({ q: deferredQ || undefined }, { signal }),
    staleTime: 20_000,
  });

  const products = listQuery.data?.products ?? [];

  const renderItem = useCallback(
    ({ item }: { item: FleaProductCard }) => {
      const uri = resolveMediaUrl(item.image_url);
      const sold = Boolean(item.is_sold) || item.status === 'sold';
      const pending = Boolean(item.is_pending) || item.status === 'pending';
      return (
        <Pressable
          style={[styles.card, { width: colW }]}
          onPress={() => router.push(`/flea/${item.id}`)}
          accessibilityRole="button"
        >
          <View style={styles.imageWrap}>
            {uri ? (
              <Image source={{ uri }} style={styles.image} />
            ) : (
              <View style={[styles.image, styles.placeholder]}>
                <Text style={styles.placeholderText}>写真なし</Text>
              </View>
            )}
            {sold ? (
              <View style={styles.badgeSold}>
                <Text style={styles.badgeText}>売り切れ</Text>
              </View>
            ) : pending ? (
              <View style={styles.badgePending}>
                <Text style={styles.badgeText}>取引中</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.price}>
            ¥{Number(item.price).toLocaleString('ja-JP')}
          </Text>
          <Text style={styles.name} numberOfLines={2}>
            {item.name}
          </Text>
          <Text style={styles.meta} numberOfLines={1}>
            {item.handover_campus_label || item.handover_campus || 'キャンパス要相談'}
          </Text>
        </Pressable>
      );
    },
    [colW]
  );

  return (
    <SafeAreaView style={styles.safe} edges={[]}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Text style={styles.title}>フリマ</Text>
          <View style={styles.headerLinks}>
            <Pressable
              onPress={() => router.push('/flea/exhibit')}
              accessibilityRole="link"
            >
              <Text style={styles.link}>出品</Text>
            </Pressable>
            <Pressable
              onPress={() => router.push('/flea/trades')}
              accessibilityRole="link"
            >
              <Text style={styles.link}>取引</Text>
            </Pressable>
          </View>
        </View>
        <Text style={styles.lead}>写真で探す · キャンパス受け渡し</Text>
        <TextInput
          style={styles.input}
          value={draft}
          onChangeText={setDraft}
          placeholder="商品を検索（例: ミクロ、ノート）"
          placeholderTextColor={brand.muted}
          returnKeyType="search"
          autoCorrect={false}
          autoCapitalize="none"
          clearButtonMode="while-editing"
        />
      </View>

      {listQuery.isPending && !listQuery.data ? (
        <View style={styles.emptyWrap}>
          <ActivityIndicator color={brand.wine} />
        </View>
      ) : listQuery.isError ? (
        <View style={styles.emptyWrap}>
          <Text style={styles.error}>フリマ一覧の取得に失敗しました</Text>
          <Pressable
            style={styles.retry}
            onPress={() => void listQuery.refetch()}
          >
            <Text style={styles.retryText}>再試行</Text>
          </Pressable>
        </View>
      ) : (
        <FlashList
          data={products}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderItem}
          numColumns={2}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={{ height: gap }} />}
          ListEmptyComponent={
            <Text style={styles.empty}>
              {deferredQ
                ? '一致する商品がありません'
                : '出品がまだありません。右上の「出品」から追加できます。'}
            </Text>
          }
        />
      )}

      <Pressable
        style={styles.fab}
        onPress={() => router.push('/flea/exhibit')}
        accessibilityRole="button"
        accessibilityLabel="出品する"
      >
        <Text style={styles.fabText}>＋ 出品</Text>
      </Pressable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: brand.canvas },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: brand.border,
    backgroundColor: brand.surface,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: { ...typography.title, color: brand.ink },
  headerLinks: { flexDirection: 'row', gap: spacing.md },
  link: { ...typography.meta, color: brand.wine, fontWeight: '700' },
  lead: { ...typography.meta, color: brand.muted },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: brand.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    ...typography.body,
    color: brand.ink,
    backgroundColor: brand.canvas,
  },
  list: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: 96,
  },
  card: {
    backgroundColor: brand.surface,
    borderRadius: radii.md,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: brand.border,
    marginRight: spacing.sm,
  },
  imageWrap: { position: 'relative' },
  image: {
    width: '100%',
    aspectRatio: 1,
    backgroundColor: brand.canvas,
  },
  placeholder: { alignItems: 'center', justifyContent: 'center' },
  placeholderText: { ...typography.meta, color: brand.muted },
  badgeSold: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15,20,25,0.72)',
    paddingVertical: 6,
    alignItems: 'center',
  },
  badgePending: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(122, 40, 58, 0.85)',
    paddingVertical: 6,
    alignItems: 'center',
  },
  badgeText: { color: '#fff', fontWeight: '700', fontSize: 12 },
  price: {
    ...typography.body,
    color: brand.ink,
    fontWeight: '800',
    paddingHorizontal: spacing.sm,
    paddingTop: spacing.xs,
  },
  name: {
    ...typography.meta,
    color: brand.ink,
    paddingHorizontal: spacing.sm,
    minHeight: 36,
  },
  meta: {
    ...typography.meta,
    color: brand.muted,
    paddingHorizontal: spacing.sm,
    paddingBottom: spacing.sm,
  },
  emptyWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    padding: spacing.xl,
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
  fab: {
    position: 'absolute',
    right: spacing.lg,
    bottom: spacing.lg,
    backgroundColor: brand.wine,
    borderRadius: radii.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  fabText: { color: '#fff', fontWeight: '800' },
});
