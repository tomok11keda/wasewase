import { useQuery } from '@tanstack/react-query';
import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useCallback, useDeferredValue, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { brand, radii, spacing, typography } from '@/constants/theme';
import { fetchFleaList, type FleaProductCard } from '@/src/api/flea';
import { queryKeys } from '@/src/api/queryKeys';
import { useAuth } from '@/src/auth/AuthProvider';

/**
 * Production-parity 5th tab: フリマ.
 * Coupons are intentionally NOT a student tab until a future IA change
 * moves flea into Discover.
 */
export default function FleaTabScreen() {
  const { me, status } = useAuth();
  const userId = me?.user?.id ?? null;
  const [draft, setDraft] = useState('');
  const deferredQ = useDeferredValue(draft.trim());

  const listQuery = useQuery({
    queryKey: queryKeys.fleaList(userId, deferredQ),
    enabled: status !== 'bootstrapping',
    queryFn: ({ signal }) =>
      fetchFleaList({ q: deferredQ || undefined }, { signal }),
    staleTime: 20_000,
  });

  const products = listQuery.data?.products ?? [];

  const renderItem = useCallback(({ item }: { item: FleaProductCard }) => {
    return (
      <Pressable
        style={styles.row}
        onPress={() => router.push(`/flea/${item.id}`)}
        accessibilityRole="button"
      >
        <Text style={styles.rowTitle} numberOfLines={2}>
          {item.name}
        </Text>
        <Text style={styles.price}>
          ¥{Number(item.price).toLocaleString('ja-JP')}
        </Text>
        <Text style={styles.rowMeta} numberOfLines={1}>
          {item.seller?.display_name || '出品者'}
          {item.handover_campus_label || item.handover_campus
            ? ` · ${item.handover_campus_label || item.handover_campus}`
            : ''}
        </Text>
      </Pressable>
    );
  }, []);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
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
        <Text style={styles.lead}>教科書・ノートなどキャンパス受け渡し</Text>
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
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <Text style={styles.empty}>
              {deferredQ
                ? '一致する商品がありません'
                : '出品がまだありません'}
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
    borderWidth: 1,
    borderColor: brand.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    ...typography.body,
    color: brand.ink,
    backgroundColor: brand.canvas,
  },
  list: { padding: spacing.lg, paddingBottom: spacing.xxl },
  row: {
    backgroundColor: brand.surface,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: brand.border,
    padding: spacing.md,
    marginBottom: spacing.sm,
    gap: 4,
  },
  rowTitle: { ...typography.body, color: brand.ink, fontWeight: '600' },
  price: { ...typography.body, color: brand.wine, fontWeight: '700' },
  rowMeta: { ...typography.meta, color: brand.muted },
  emptyWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.md,
  },
  empty: { ...typography.body, color: brand.muted, textAlign: 'center' },
  error: { ...typography.body, color: brand.wine, textAlign: 'center' },
  retry: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: brand.wine,
  },
  retryText: { ...typography.meta, color: '#fff', fontWeight: '700' },
});
