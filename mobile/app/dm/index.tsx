import { FlashList } from '@shopify/flash-list';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { brand, radii, spacing, typography } from '@/constants/theme';
import { fetchDmInbox } from '@/src/api/dm';
import type { DmInboxTab, InboxItem } from '@/src/api/dmTypes';
import { queryKeys } from '@/src/api/queryKeys';
import { useAuth } from '@/src/auth/AuthProvider';

const TABS: { key: DmInboxTab; label: string }[] = [
  { key: 'all', label: 'すべて' },
  { key: 'dm', label: 'DM' },
  { key: 'trade', label: '取引' },
];

export default function DmInboxScreen() {
  const { me, status } = useAuth();
  const userId = me?.user?.id ?? null;
  const [tab, setTab] = useState<DmInboxTab>('all');

  const inboxQuery = useQuery({
    queryKey: queryKeys.dmInbox(userId, tab),
    enabled: status === 'authenticated',
    queryFn: ({ signal }) => fetchDmInbox(tab, { signal }),
    staleTime: 15_000,
  });

  const conversations = inboxQuery.data?.conversations ?? [];
  const tabCounts = inboxQuery.data?.tab_counts ?? {};

  const onRefresh = useCallback(() => {
    void inboxQuery.refetch();
  }, [inboxQuery]);

  const renderItem = useCallback(({ item }: { item: InboxItem }) => {
    return (
      <Pressable
        style={styles.row}
        onPress={() => router.push(`/dm/${item.room_id}`)}
        accessibilityRole="button"
        accessibilityLabel={`${item.display_name}との会話`}
      >
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>
            {item.partner?.initial || item.display_name.slice(0, 1) || '?'}
          </Text>
        </View>
        <View style={styles.rowBody}>
          <View style={styles.rowTop}>
            <Text style={styles.name} numberOfLines={1}>
              {item.display_name}
            </Text>
            {item.unread_count > 0 ? (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>
                  {item.unread_count > 99 ? '99+' : item.unread_count}
                </Text>
              </View>
            ) : null}
          </View>
          {item.subtitle ? (
            <Text style={styles.subtitle} numberOfLines={1}>
              {item.subtitle}
            </Text>
          ) : null}
          <Text style={styles.preview} numberOfLines={1}>
            {item.latest_body || 'メッセージはありません'}
          </Text>
        </View>
      </Pressable>
    );
  }, []);

  if (status !== 'authenticated') {
    return (
      <SafeAreaView style={styles.safe} edges={['bottom']}>
        <View style={styles.center}>
          <Text style={styles.emptyTitle}>ログインが必要です</Text>
          <Text style={styles.hint}>メッセージを見るにはログインしてください</Text>
          <Pressable style={styles.retry} onPress={() => router.push('/login')}>
            <Text style={styles.retryText}>ログイン</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  let body;
  if (inboxQuery.isPending && conversations.length === 0) {
    body = (
      <View style={styles.center}>
        <ActivityIndicator color={brand.wine} />
        <Text style={styles.hint}>受信トレイを読み込み中…</Text>
      </View>
    );
  } else if (inboxQuery.isError && conversations.length === 0) {
    body = (
      <View style={styles.center}>
        <Text style={styles.error}>受信トレイを読み込めませんでした</Text>
        <Text style={styles.hint}>
          {inboxQuery.error instanceof Error
            ? inboxQuery.error.message
            : 'ネットワークを確認してください'}
        </Text>
        <Pressable style={styles.retry} onPress={() => void inboxQuery.refetch()}>
          <Text style={styles.retryText}>再試行</Text>
        </Pressable>
      </View>
    );
  } else {
    body = (
      <FlashList
        data={conversations}
        keyExtractor={(item) => `${item.kind}-${item.room_id}`}
        renderItem={renderItem}
        refreshControl={
          <RefreshControl
            refreshing={inboxQuery.isRefetching}
            onRefresh={onRefresh}
            tintColor={brand.wine}
          />
        }
        ListEmptyComponent={
          <View style={styles.centerPad}>
            <Text style={styles.emptyTitle}>メッセージはまだありません</Text>
            <Text style={styles.hint}>プロフィールからDMを始められます</Text>
          </View>
        }
        contentContainerStyle={styles.list}
        drawDistance={250}
      />
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <View style={styles.tabs}>
        {TABS.map((t) => {
          const active = tab === t.key;
          const count = Number(tabCounts[t.key] ?? 0);
          return (
            <Pressable
              key={t.key}
              style={[styles.tab, active && styles.tabActive]}
              onPress={() => setTab(t.key)}
            >
              <Text style={[styles.tabText, active && styles.tabTextActive]}>
                {t.label}
                {count > 0 ? ` ${count}` : ''}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {body}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: brand.canvas },
  tabs: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: brand.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: brand.border,
  },
  tab: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radii.sm,
    backgroundColor: brand.canvas,
  },
  tabActive: { backgroundColor: brand.wineSoft },
  tabText: { ...typography.meta, color: brand.muted, fontWeight: '600' },
  tabTextActive: { color: brand.wine },
  list: { paddingBottom: spacing.xxl, flexGrow: 1 },
  row: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: brand.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: brand.border,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: radii.pill,
    backgroundColor: brand.wine,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  rowBody: { flex: 1, gap: 2 },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  name: { ...typography.section, color: brand.ink, flex: 1, fontSize: 15 },
  subtitle: { ...typography.meta, color: brand.muted },
  preview: { ...typography.body, color: brand.muted, fontSize: 13 },
  badge: {
    minWidth: 20,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radii.pill,
    backgroundColor: brand.wine,
    alignItems: 'center',
  },
  badgeText: { ...typography.badge, color: '#fff' },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    gap: spacing.sm,
  },
  centerPad: {
    paddingTop: spacing.xxl * 2,
    paddingHorizontal: spacing.xl,
    alignItems: 'center',
    gap: spacing.sm,
  },
  emptyTitle: { ...typography.section, color: brand.ink, textAlign: 'center' },
  hint: { ...typography.meta, color: brand.muted, textAlign: 'center' },
  error: { ...typography.section, color: brand.danger, textAlign: 'center' },
  retry: {
    marginTop: spacing.md,
    backgroundColor: brand.wine,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radii.sm,
  },
  retryText: { color: '#fff', fontWeight: '700' },
});
