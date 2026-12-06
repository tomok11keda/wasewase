import { useQuery } from '@tanstack/react-query';
import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useCallback, useEffect } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { brand, radii, spacing, typography } from '@/constants/theme';
import { fetchTradeInbox, type TradeInboxResponse } from '@/src/api/flea';
import { queryKeys } from '@/src/api/queryKeys';
import { useAuth } from '@/src/auth/AuthProvider';

type TradeRow = TradeInboxResponse['conversations'][number];

export default function FleaTradesScreen() {
  const { me, status } = useAuth();
  const userId = me?.user?.id ?? null;

  useEffect(() => {
    if (status === 'bootstrapping') return;
    if (status !== 'authenticated') {
      router.replace('/login');
    }
  }, [status]);

  const inboxQuery = useQuery({
    queryKey: queryKeys.fleaTradeInbox(userId),
    enabled: status === 'authenticated',
    queryFn: ({ signal }) => fetchTradeInbox({ signal }),
    staleTime: 12_000,
  });

  const conversations = (inboxQuery.data?.conversations ?? []).filter(
    (row) => row.kind === 'trade'
  );

  const onPress = useCallback((item: TradeRow) => {
    router.push(`/flea/chats/${item.room_id}`);
  }, []);

  const renderItem = useCallback(
    ({ item }: { item: TradeRow }) => (
      <Pressable
        style={styles.row}
        onPress={() => onPress(item)}
        accessibilityRole="button"
      >
        <Text style={styles.status}>{item.status_label || '取引'}</Text>
        <Text style={styles.title} numberOfLines={1}>
          {item.display_name}
        </Text>
        <Text style={styles.meta} numberOfLines={1}>
          {item.subtitle}
          {item.latest_body ? ` · ${item.latest_body}` : ''}
        </Text>
      </Pressable>
    ),
    [onPress]
  );

  if (status !== 'authenticated') {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <Text style={styles.error}>ログインが必要です</Text>
          <Pressable style={styles.retry} onPress={() => router.push('/login')}>
            <Text style={styles.retryText}>ログイン</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <View style={styles.header}>
        <Text style={styles.heading}>取引</Text>
        <Text style={styles.lead}>フリマの進行中・完了した取引チャット</Text>
      </View>

      {inboxQuery.isPending && conversations.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator color={brand.wine} />
        </View>
      ) : inboxQuery.isError ? (
        <View style={styles.center}>
          <Text style={styles.error}>取引一覧を読み込めませんでした</Text>
          <Pressable
            style={styles.retry}
            onPress={() => void inboxQuery.refetch()}
          >
            <Text style={styles.retryText}>再試行</Text>
          </Pressable>
        </View>
      ) : (
        <FlashList
          data={conversations}
          keyExtractor={(item) => `trade-${item.room_id}`}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <Text style={styles.empty}>進行中の取引はありません</Text>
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
    paddingBottom: spacing.md,
    gap: spacing.xs,
    backgroundColor: brand.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: brand.border,
  },
  heading: { ...typography.title, color: brand.ink },
  lead: { ...typography.meta, color: brand.muted },
  list: { paddingBottom: spacing.xxl },
  row: {
    backgroundColor: brand.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: brand.border,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: 4,
  },
  status: { ...typography.badge, color: brand.wine },
  title: { ...typography.body, color: brand.ink, fontWeight: '700' },
  meta: { ...typography.meta, color: brand.muted },
  center: {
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
});
