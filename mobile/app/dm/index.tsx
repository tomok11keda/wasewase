import { FlashList } from '@shopify/flash-list';
import { useQuery } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { Href } from 'expo-router';

import { brand, radii, spacing, typography } from '@/constants/theme';
import { fetchDmInbox, fetchMessageRequests } from '@/src/api/dm';
import type {
  DmInboxSegment,
  InboxItem,
  MessageRequestItem,
} from '@/src/api/dmTypes';
import { queryKeys } from '@/src/api/queryKeys';
import { useAuth } from '@/src/auth/AuthProvider';
import { StackScreen } from '@/src/ui/StackScreen';

const SEGMENTS: { key: DmInboxSegment; label: string }[] = [
  { key: 'all', label: 'すべて' },
  { key: 'dm', label: 'DM' },
  { key: 'group', label: 'グループ' },
  { key: 'requests', label: 'リクエスト' },
];

/** Cap spa_path → typed Expo Router href (course talk must not go to /dm/:room). */
export function conversationHref(item: InboxItem): Href {
  if (item.kind === 'group' || item.kind === 'group_invite') {
    return {
      pathname: '/dm/groups/[roomId]',
      params: { roomId: String(item.room_id) },
    };
  }
  if (item.spa_path?.startsWith('/dm/groups/')) {
    const m = /^\/dm\/groups\/(\d+)/.exec(item.spa_path.split('?')[0]);
    if (m) {
      return { pathname: '/dm/groups/[roomId]', params: { roomId: m[1] } };
    }
  }
  // Course talk inbox rows: spa_path `/courses/<offeringId>/talk?...` or offering_id
  if (item.kind === 'course' || item.spa_path?.startsWith('/courses/')) {
    const path = (item.spa_path || '').split('?')[0];
    const m = /^\/courses\/(\d+)\/talk\/?$/.exec(path);
    const offeringId = m?.[1] || (item.offering_id ? String(item.offering_id) : '');
    if (offeringId) {
      return { pathname: '/courses/[id]/talk', params: { id: offeringId } };
    }
    if (item.room_id) {
      return {
        pathname: '/courses/talk/[roomId]',
        params: { roomId: String(item.room_id) },
      };
    }
  }
  if (item.kind === 'trade' || item.spa_path?.startsWith('/flea/chats/')) {
    const path = (item.spa_path || '').split('?')[0];
    const m = /^\/flea\/chats\/(\d+)/.exec(path);
    const roomId = m?.[1] || (item.room_id ? String(item.room_id) : '');
    if (roomId) {
      return { pathname: '/flea/chats/[roomId]', params: { roomId } };
    }
  }
  return {
    pathname: '/dm/[roomId]',
    params: { roomId: String(item.room_id) },
  };
}

function filterBySegment(
  conversations: InboxItem[],
  segment: DmInboxSegment
): InboxItem[] {
  if (segment === 'all') return conversations;
  if (segment === 'dm') return conversations.filter((c) => c.kind === 'dm');
  if (segment === 'group') {
    return conversations.filter(
      (c) => c.kind === 'group' || c.kind === 'group_invite'
    );
  }
  return [];
}

export default function DmInboxScreen() {
  const { me, status } = useAuth();
  const userId = me?.user?.id ?? null;
  const [segment, setSegment] = useState<DmInboxSegment>('all');

  const inboxQuery = useQuery({
    queryKey: queryKeys.dmInbox(userId, 'all'),
    enabled: status === 'authenticated' && segment !== 'requests',
    queryFn: ({ signal }) => fetchDmInbox('all', { signal }),
    staleTime: 15_000,
  });

  const requestsQuery = useQuery({
    queryKey: queryKeys.dmMessageRequests(userId),
    enabled: status === 'authenticated',
    queryFn: ({ signal }) => fetchMessageRequests({ signal }),
    staleTime: 15_000,
  });

  const conversations = useMemo(
    () => filterBySegment(inboxQuery.data?.conversations ?? [], segment),
    [inboxQuery.data?.conversations, segment]
  );
  const requestCount =
    inboxQuery.data?.message_request_count ??
    requestsQuery.data?.count ??
    0;
  const requests = requestsQuery.data?.requests ?? [];

  const segmentCounts = useMemo(() => {
    const all = inboxQuery.data?.conversations ?? [];
    return {
      all: all.length,
      dm: all.filter((c) => c.kind === 'dm').length,
      group: all.filter(
        (c) => c.kind === 'group' || c.kind === 'group_invite'
      ).length,
      requests: requestCount,
    };
  }, [inboxQuery.data?.conversations, requestCount]);

  const onRefresh = useCallback(() => {
    if (segment === 'requests') {
      void requestsQuery.refetch();
    } else {
      void inboxQuery.refetch();
      void requestsQuery.refetch();
    }
  }, [inboxQuery, requestsQuery, segment]);

  const renderConversation = useCallback(({ item }: { item: InboxItem }) => {
    const isGroup = item.kind === 'group' || item.kind === 'group_invite';
    return (
      <Pressable
        style={styles.row}
        onPress={() => router.push(conversationHref(item))}
        accessibilityRole="button"
        accessibilityLabel={`${item.display_name}との会話`}
      >
        <View style={[styles.avatar, isGroup && styles.avatarGroup]}>
          <Text style={styles.avatarText}>
            {item.partner?.initial || item.display_name.slice(0, 1) || '?'}
          </Text>
        </View>
        <View style={styles.rowBody}>
          <View style={styles.rowTop}>
            <Text style={styles.name} numberOfLines={1}>
              {item.display_name}
            </Text>
            {item.kind === 'group_invite' ? (
              <Text style={styles.inviteTag}>招待</Text>
            ) : null}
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

  const renderRequest = useCallback(
    ({ item }: { item: MessageRequestItem }) => {
      const name = item.from_user?.display_name || 'ユーザー';
      return (
        <Pressable
          style={styles.row}
          onPress={() => router.push(`/dm/requests` as never)}
          accessibilityRole="button"
          accessibilityLabel={`${name}からのメッセージリクエスト`}
        >
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {item.from_user?.initial || name.slice(0, 1) || '?'}
            </Text>
          </View>
          <View style={styles.rowBody}>
            <View style={styles.rowTop}>
              <Text style={styles.name} numberOfLines={1}>
                {name}
              </Text>
              <Text style={styles.inviteTag}>リクエスト</Text>
            </View>
            <Text style={styles.preview} numberOfLines={1}>
              {item.preview || 'メッセージを確認する'}
            </Text>
          </View>
        </Pressable>
      );
    },
    []
  );

  if (status !== 'authenticated') {
    return (
      <StackScreen>
        <View style={styles.center}>
          <Text style={styles.emptyTitle}>ログインが必要です</Text>
          <Text style={styles.hint}>メッセージを見るにはログインしてください</Text>
          <Pressable style={styles.retry} onPress={() => router.push('/login')}>
            <Text style={styles.retryText}>ログイン</Text>
          </Pressable>
        </View>
      </StackScreen>
    );
  }

  const loadingConversations =
    segment !== 'requests' &&
    inboxQuery.isPending &&
    conversations.length === 0;
  const errorConversations =
    segment !== 'requests' &&
    inboxQuery.isError &&
    conversations.length === 0;
  const loadingRequests =
    segment === 'requests' &&
    requestsQuery.isPending &&
    requests.length === 0;
  const errorRequests =
    segment === 'requests' &&
    requestsQuery.isError &&
    requests.length === 0;

  let body;
  if (loadingConversations || loadingRequests) {
    body = (
      <View style={styles.center}>
        <ActivityIndicator color={brand.wine} />
        <Text style={styles.hint}>
          {segment === 'requests'
            ? 'リクエストを読み込み中…'
            : '受信トレイを読み込み中…'}
        </Text>
      </View>
    );
  } else if (errorConversations || errorRequests) {
    const err = segment === 'requests' ? requestsQuery.error : inboxQuery.error;
    body = (
      <View style={styles.center}>
        <Text style={styles.error}>読み込めませんでした</Text>
        <Text style={styles.hint}>
          {err instanceof Error ? err.message : 'ネットワークを確認してください'}
        </Text>
        <Pressable style={styles.retry} onPress={onRefresh}>
          <Text style={styles.retryText}>再試行</Text>
        </Pressable>
      </View>
    );
  } else if (segment === 'requests') {
    body = (
      <FlashList
        data={requests}
        keyExtractor={(item) => `req-${item.id}`}
        renderItem={renderRequest}
        refreshControl={
          <RefreshControl
            refreshing={requestsQuery.isRefetching}
            onRefresh={onRefresh}
            tintColor={brand.wine}
          />
        }
        ListHeaderComponent={
          <View style={styles.listHeader}>
            <Text style={styles.listHeaderText}>
              フォローしていないユーザーからのメッセージです。承認・拒否はリクエスト画面で行えます。
            </Text>
            <Pressable
              style={styles.linkBtn}
              onPress={() => router.push('/dm/requests' as never)}
            >
              <Text style={styles.linkBtnText}>リクエストを管理</Text>
            </Pressable>
          </View>
        }
        ListEmptyComponent={
          <View style={styles.centerPad}>
            <Text style={styles.emptyTitle}>リクエストはありません</Text>
            <Text style={styles.hint}>
              新しいメッセージリクエストが届くとここに表示されます
            </Text>
          </View>
        }
        contentContainerStyle={styles.list}
        drawDistance={250}
      />
    );
  } else {
    body = (
      <FlashList
        data={conversations}
        keyExtractor={(item) => `${item.kind}-${item.room_id}`}
        renderItem={renderConversation}
        refreshControl={
          <RefreshControl
            refreshing={inboxQuery.isRefetching}
            onRefresh={onRefresh}
            tintColor={brand.wine}
          />
        }
        ListHeaderComponent={
          requestCount > 0 && segment === 'all' ? (
            <Pressable
              style={styles.requestBanner}
              onPress={() => {
                setSegment('requests');
                router.push('/dm/requests' as never);
              }}
            >
              <Text style={styles.requestBannerText}>
                メッセージリクエスト
              </Text>
              <View style={styles.badge}>
                <Text style={styles.badgeText}>
                  {requestCount > 99 ? '99+' : requestCount}
                </Text>
              </View>
            </Pressable>
          ) : null
        }
        ListEmptyComponent={
          <View style={styles.centerPad}>
            <Text style={styles.emptyTitle}>
              {segment === 'group'
                ? 'グループはまだありません'
                : 'メッセージはまだありません'}
            </Text>
            <Text style={styles.hint}>
              {segment === 'group'
                ? '右上からグループを作成できます'
                : 'プロフィールからDMを始められます'}
            </Text>
          </View>
        }
        contentContainerStyle={styles.list}
        drawDistance={250}
      />
    );
  }

  return (
    <StackScreen>
      <Stack.Screen options={inboxOptions} />
      <View style={styles.tabs}>
        {SEGMENTS.map((t) => {
          const active = segment === t.key;
          const count = Number(segmentCounts[t.key] ?? 0);
          return (
            <Pressable
              key={t.key}
              style={[styles.tab, active && styles.tabActive]}
              onPress={() => {
                if (t.key === 'requests') {
                  setSegment('requests');
                } else {
                  setSegment(t.key);
                }
              }}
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
    </StackScreen>
  );
}

const styles = StyleSheet.create({
  headerAction: {
    ...typography.meta,
    color: brand.wine,
    fontWeight: '700',
    marginRight: spacing.sm,
  },
  tabs: {
    flexDirection: 'row',
    flexWrap: 'wrap',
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
  listHeader: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: spacing.sm,
    backgroundColor: brand.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: brand.border,
  },
  listHeaderText: { ...typography.meta, color: brand.muted },
  linkBtn: {
    alignSelf: 'flex-start',
    paddingVertical: spacing.xs,
  },
  linkBtnText: { ...typography.meta, color: brand.wine, fontWeight: '700' },
  requestBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginHorizontal: spacing.lg,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    backgroundColor: brand.wineSoft,
    borderRadius: radii.sm,
  },
  requestBannerText: {
    ...typography.meta,
    color: brand.wine,
    fontWeight: '700',
    flex: 1,
  },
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
  avatarGroup: {
    borderRadius: radii.md,
    backgroundColor: brand.ink,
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
  inviteTag: {
    ...typography.badge,
    color: brand.wine,
    fontWeight: '700',
  },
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

// Expo Router applies options in a layout effect. Keep this reference stable.
const inboxOptions = {
  title: 'メッセージ',
  headerRight: () => (
    <Pressable
      onPress={() => router.push('/dm/groups/new')}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel="グループ作成"
    >
      <Text style={styles.headerAction}>グループ</Text>
    </Pressable>
  ),
};
