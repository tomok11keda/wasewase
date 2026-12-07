import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { brand, radii, spacing, typography } from '@/constants/theme';
import { ApiClientError } from '@/src/api/client';
import {
  deleteListing,
  purchaseErrorMessage,
  purchaseProduct,
  startChat,
  fetchFleaProduct,
} from '@/src/api/flea';
import { resolveMediaUrl } from '@/src/api/media';
import { queryKeys } from '@/src/api/queryKeys';
import { useAuth } from '@/src/auth/AuthProvider';

export default function FleaProductScreen() {
  const rawId = useLocalSearchParams<{ id: string }>().id;
  const productId = Number(rawId);
  const { me, status } = useAuth();
  const userId = me?.user?.id ?? null;
  const queryClient = useQueryClient();
  const [actionError, setActionError] = useState<string | null>(null);

  const detailQuery = useQuery({
    queryKey: queryKeys.fleaProduct(productId, userId),
    enabled:
      Number.isFinite(productId) && productId > 0 && status !== 'bootstrapping',
    queryFn: ({ signal }) => fetchFleaProduct(productId, { signal }),
    staleTime: 20_000,
  });

  const product = detailQuery.data?.product;

  const requireAuth = useCallback(() => {
    if (status !== 'authenticated') {
      router.push('/login');
      return false;
    }
    return true;
  }, [status]);

  const goToRoom = useCallback((roomId: number) => {
    router.push(`/flea/chats/${roomId}`);
  }, []);

  const purchaseMutation = useMutation({
    mutationFn: () => purchaseProduct(productId),
    onSuccess: (data) => {
      setActionError(null);
      void queryClient.invalidateQueries({
        queryKey: queryKeys.fleaProduct(productId, userId),
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.fleaTradeInbox(userId),
      });
      goToRoom(data.room_id);
    },
    onError: (err: Error) => {
      const code =
        err instanceof ApiClientError ? err.code : err.message || 'purchase_failed';
      setActionError(purchaseErrorMessage(code));
    },
  });

  const chatMutation = useMutation({
    mutationFn: () => startChat(productId),
    onSuccess: (data) => {
      setActionError(null);
      void queryClient.invalidateQueries({
        queryKey: queryKeys.fleaProduct(productId, userId),
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.fleaTradeInbox(userId),
      });
      goToRoom(data.room_id);
    },
    onError: (err: Error) => {
      const code = err instanceof ApiClientError ? err.code : err.message;
      setActionError(
        code === 'own_product'
          ? '自分の商品には相談できません。'
          : code === 'sold'
            ? 'この商品はすでに売却済みです。'
            : '相談を開始できませんでした。'
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => deleteListing(productId),
    onSuccess: async () => {
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ['flea-list'] });
      router.replace('/(tabs)/flea');
    },
    onError: (err: Error) => {
      const code = err instanceof ApiClientError ? err.code : err.message;
      setActionError(
        code === 'has_active_trade' || code === 'pending'
          ? '取引中の商品は削除できません。'
          : '削除できませんでした。'
      );
    },
  });

  const busy =
    purchaseMutation.isPending ||
    chatMutation.isPending ||
    deleteMutation.isPending;

  const onPurchase = () => {
    if (!requireAuth() || !product?.can_purchase || busy) return;
    Alert.alert('即決購入', 'この商品を即決購入しますか？（アプリ内課金なし）', [
      { text: 'キャンセル', style: 'cancel' },
      {
        text: '購入する',
        onPress: () => purchaseMutation.mutate(),
      },
    ]);
  };

  const onConsult = () => {
    if (!requireAuth() || busy) return;
    if (!(product?.can_negotiate || product?.can_contact_seller)) return;
    chatMutation.mutate();
  };

  const onDelete = () => {
    if (!requireAuth() || !product?.can_delete || busy) return;
    Alert.alert('出品を削除', 'この出品を削除しますか？元に戻せません。', [
      { text: 'キャンセル', style: 'cancel' },
      {
        text: '削除する',
        style: 'destructive',
        onPress: () => deleteMutation.mutate(),
      },
    ]);
  };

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
          {(() => {
            const uri = resolveMediaUrl(product.image_url);
            return uri ? (
              <Image source={{ uri }} style={styles.hero} />
            ) : (
              <View style={[styles.hero, styles.heroPlaceholder]}>
                <Text style={styles.heroPlaceholderText}>写真なし</Text>
              </View>
            );
          })()}
          <View style={styles.topRow}>
            <Text style={styles.status}>
              {product.is_sold
                ? '売却済み'
                : product.is_pending
                  ? '取引中'
                  : '出品中'}
            </Text>
            <Pressable
              onPress={() => {
                if (!requireAuth()) return;
                router.push('/flea/trades');
              }}
              accessibilityRole="link"
            >
              <Text style={styles.tradesLink}>取引</Text>
            </Pressable>
          </View>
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

          {actionError ? (
            <Text style={styles.actionError}>{actionError}</Text>
          ) : null}

          {product.user_chat_room?.id ? (
            <Pressable
              style={styles.secondaryBtn}
              onPress={() => {
                if (!requireAuth()) return;
                goToRoom(product.user_chat_room!.id);
              }}
            >
              <Text style={styles.secondaryBtnText}>取引チャットを開く</Text>
            </Pressable>
          ) : null}

          {(product.seller_chat_rooms?.length ?? 0) > 0 ? (
            <View style={styles.sellerRooms}>
              <Text style={styles.section}>進行中の相談</Text>
              {product.seller_chat_rooms!.map((room) => (
                <Pressable
                  key={room.id}
                  style={styles.secondaryBtn}
                  onPress={() => goToRoom(room.id)}
                >
                  <Text style={styles.secondaryBtnText}>
                    {room.buyer?.display_name || '購入希望者'}（{room.deal_status}）
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          <View style={styles.actions}>
            {product.can_purchase ? (
              <Pressable
                style={[styles.primaryBtn, busy && styles.btnDisabled]}
                onPress={onPurchase}
                disabled={busy}
              >
                <Text style={styles.primaryBtnText}>
                  {purchaseMutation.isPending ? '処理中…' : '購入する'}
                </Text>
              </Pressable>
            ) : null}
            {product.can_negotiate || product.can_contact_seller ? (
              <Pressable
                style={[styles.outlineBtn, busy && styles.btnDisabled]}
                onPress={onConsult}
                disabled={busy}
              >
                <Text style={styles.outlineBtnText}>
                  {chatMutation.isPending ? '処理中…' : '相談する'}
                </Text>
              </Pressable>
            ) : null}
            {product.can_delete ? (
              <Pressable
                style={[styles.dangerBtn, busy && styles.btnDisabled]}
                onPress={onDelete}
                disabled={busy}
              >
                <Text style={styles.dangerBtnText}>
                  {deleteMutation.isPending ? '削除中…' : '出品を削除'}
                </Text>
              </Pressable>
            ) : null}
          </View>

          <Text style={styles.hint}>
            購入・相談は取引チャットへ進みます（現金手渡し想定）。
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
  body: { paddingBottom: spacing.xxl, gap: spacing.sm },
  hero: {
    width: '100%',
    aspectRatio: 1,
    backgroundColor: brand.canvas,
    marginBottom: spacing.sm,
  },
  heroPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  heroPlaceholderText: { ...typography.meta, color: brand.muted },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
  },
  status: { ...typography.badge, color: brand.wine },
  tradesLink: { ...typography.meta, color: brand.wine, fontWeight: '700' },
  name: {
    ...typography.title,
    color: brand.ink,
    paddingHorizontal: spacing.lg,
  },
  price: {
    ...typography.section,
    color: brand.ink,
    fontSize: 24,
    marginTop: spacing.xs,
    paddingHorizontal: spacing.lg,
  },
  seller: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.md,
    marginHorizontal: spacing.lg,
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
  meta: {
    ...typography.meta,
    color: brand.muted,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  section: {
    ...typography.section,
    color: brand.ink,
    marginTop: spacing.lg,
    paddingHorizontal: spacing.lg,
  },
  description: {
    ...typography.body,
    color: brand.ink,
    paddingHorizontal: spacing.lg,
  },
  actionError: {
    ...typography.meta,
    color: brand.danger,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  actions: {
    marginTop: spacing.xl,
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
  },
  primaryBtn: {
    backgroundColor: brand.wine,
    paddingVertical: spacing.md,
    borderRadius: radii.sm,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  outlineBtn: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: brand.wine,
    paddingVertical: spacing.md,
    borderRadius: radii.sm,
    alignItems: 'center',
    backgroundColor: brand.surface,
  },
  outlineBtnText: { color: brand.wine, fontWeight: '700', fontSize: 16 },
  dangerBtn: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: brand.danger,
    paddingVertical: spacing.md,
    borderRadius: radii.sm,
    alignItems: 'center',
    backgroundColor: brand.surface,
  },
  dangerBtnText: { color: brand.danger, fontWeight: '700', fontSize: 16 },
  secondaryBtn: {
    marginTop: spacing.sm,
    backgroundColor: brand.wineSoft,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radii.sm,
  },
  secondaryBtnText: { color: brand.wine, fontWeight: '600' },
  sellerRooms: { gap: spacing.xs },
  btnDisabled: { opacity: 0.55 },
  hint: {
    ...typography.meta,
    color: brand.muted,
    marginTop: spacing.md,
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
