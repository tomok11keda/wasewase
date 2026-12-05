import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { brand, radii, spacing, typography } from '@/constants/theme';
import { fetchFleaProduct } from '@/src/api/flea';
import { queryKeys } from '@/src/api/queryKeys';
import { useAuth } from '@/src/auth/AuthProvider';

export default function FleaProductScreen() {
  const rawId = useLocalSearchParams<{ id: string }>().id;
  const productId = Number(rawId);
  const { me, status } = useAuth();
  const userId = me?.user?.id ?? null;

  const detailQuery = useQuery({
    queryKey: queryKeys.fleaProduct(productId, userId),
    enabled:
      Number.isFinite(productId) && productId > 0 && status !== 'bootstrapping',
    queryFn: ({ signal }) => fetchFleaProduct(productId, { signal }),
    staleTime: 20_000,
  });

  const product = detailQuery.data?.product;

  if (!Number.isFinite(productId) || productId <= 0) {
    return (
      <SafeAreaView style={styles.safe}>
        <Text style={styles.error}>商品IDが不正です</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      {detailQuery.isPending && !product ? (
        <View style={styles.center}>
          <ActivityIndicator color={brand.wine} />
        </View>
      ) : detailQuery.isError && !product ? (
        <View style={styles.center}>
          <Text style={styles.error}>商品を読み込めませんでした</Text>
          <Pressable
            style={styles.retry}
            onPress={() => void detailQuery.refetch()}
          >
            <Text style={styles.retryText}>再試行</Text>
          </Pressable>
        </View>
      ) : product ? (
        <ScrollView contentContainerStyle={styles.body}>
          <Text style={styles.status}>
            {product.is_sold
              ? '売却済み'
              : product.is_pending
                ? '取引中'
                : '出品中'}
          </Text>
          <Text style={styles.name}>{product.name}</Text>
          <Text style={styles.price}>
            ¥{product.price.toLocaleString('ja-JP')}
          </Text>

          <Pressable
            style={styles.seller}
            onPress={() => {
              if (product.seller?.id) router.push(`/users/${product.seller.id}`);
            }}
            disabled={!product.seller?.id}
          >
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {product.seller.initial ||
                  product.seller.display_name.slice(0, 1)}
              </Text>
            </View>
            <View style={styles.sellerText}>
              <Text style={styles.sellerName}>{product.seller.display_name}</Text>
              <Text style={styles.sellerHandle}>@{product.seller.username}</Text>
            </View>
          </Pressable>

          {(product.course_name || product.handover_campus_label) && (
            <Text style={styles.meta}>
              {[product.course_name, product.handover_campus_label]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          )}

          <Text style={styles.section}>説明</Text>
          <Text style={styles.description}>
            {product.description || '説明はありません。'}
          </Text>

          <Text style={styles.readOnly}>
            このスプリントでは閲覧のみです（購入・チャットは未接続）。
          </Text>
        </ScrollView>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: brand.canvas },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  body: { padding: spacing.lg, gap: spacing.sm, paddingBottom: spacing.xxl },
  status: { ...typography.badge, color: brand.wine },
  name: { ...typography.title, color: brand.ink },
  price: {
    ...typography.section,
    color: brand.ink,
    fontSize: 24,
    marginTop: spacing.xs,
  },
  seller: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.md,
    backgroundColor: brand.surface,
    padding: spacing.md,
    borderRadius: radii.md,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: radii.pill,
    backgroundColor: brand.wine,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#fff', fontWeight: '700', fontSize: 18 },
  sellerText: { flex: 1, gap: 2 },
  sellerName: { ...typography.body, color: brand.ink, fontWeight: '700' },
  sellerHandle: { ...typography.meta, color: brand.muted },
  meta: { ...typography.meta, color: brand.muted, marginTop: spacing.sm },
  section: {
    ...typography.section,
    color: brand.ink,
    marginTop: spacing.lg,
  },
  description: { ...typography.body, color: brand.ink },
  readOnly: {
    ...typography.meta,
    color: brand.muted,
    marginTop: spacing.xl,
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
