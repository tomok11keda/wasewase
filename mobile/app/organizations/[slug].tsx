import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FlashList } from '@shopify/flash-list';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FeedPostCard } from '@/components/FeedPostCard';
import { brand, radii, spacing, typography } from '@/constants/theme';
import {
  fetchOrganizationDetail,
  fetchOrganizationEvents,
  fetchOrganizationPosts,
  joinRecruitingChat,
  leaveRecruitingChat,
  type OrganizationEventCard,
  type RecruitingChatSummary,
} from '@/src/api/organizations';
import { queryKeys } from '@/src/api/queryKeys';
import { timelinePostKey } from '@/src/api/timeline';
import type { TimelinePost } from '@/src/api/timelineTypes';
import { useAuth } from '@/src/auth/AuthProvider';

type TabKey = 'posts' | 'events' | 'chat';

export default function OrganizationDetailScreen() {
  const slug = String(useLocalSearchParams<{ slug: string }>().slug || '');
  const { status, me } = useAuth();
  const userId = me?.user?.id ?? null;
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<TabKey>('posts');
  const [actionError, setActionError] = useState<string | null>(null);

  const detailQuery = useQuery({
    queryKey: queryKeys.organization(slug, userId),
    enabled: Boolean(slug) && status !== 'bootstrapping',
    queryFn: ({ signal }) => fetchOrganizationDetail(slug, { signal }),
    staleTime: 30_000,
  });

  const postsQuery = useQuery({
    queryKey: queryKeys.organizationPosts(slug, userId),
    enabled: Boolean(slug) && status !== 'bootstrapping' && tab === 'posts',
    queryFn: ({ signal }) => fetchOrganizationPosts(slug, {}, { signal }),
    staleTime: 30_000,
  });

  const eventsQuery = useQuery({
    queryKey: queryKeys.organizationEvents(slug, userId),
    enabled: Boolean(slug) && status !== 'bootstrapping' && tab === 'events',
    queryFn: ({ signal }) => fetchOrganizationEvents(slug, {}, { signal }),
    staleTime: 30_000,
  });

  const org = detailQuery.data?.organization;
  const chats = detailQuery.data?.recruiting_chats ?? [];
  const primaryChat = detailQuery.data?.recruiting_chat ?? chats[0] ?? null;

  const invalidateOrg = () => {
    void queryClient.invalidateQueries({
      queryKey: queryKeys.organization(slug, userId),
    });
  };

  const joinMutation = useMutation({
    mutationFn: (chat: RecruitingChatSummary) =>
      joinRecruitingChat(slug, chat.id),
    onSuccess: () => {
      setActionError(null);
      invalidateOrg();
    },
    onError: (err: Error) => {
      setActionError(err.message || '参加できませんでした');
    },
  });

  const leaveMutation = useMutation({
    mutationFn: (chat: RecruitingChatSummary) =>
      leaveRecruitingChat(slug, chat.id),
    onSuccess: () => {
      setActionError(null);
      invalidateOrg();
    },
    onError: (err: Error) => {
      setActionError(err.message || '退出できませんでした');
    },
  });

  const posts = useMemo(
    () => postsQuery.data?.posts ?? [],
    [postsQuery.data]
  );
  const events = useMemo(
    () => eventsQuery.data?.events ?? [],
    [eventsQuery.data]
  );

  const header = org ? (
    <View style={styles.headerBlock}>
      <View style={styles.hero}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{(org.name || '?').slice(0, 1)}</Text>
        </View>
        <Text style={styles.name}>
          {org.name}
          {org.is_verified ? ' ✓' : ''}
        </Text>
        <Text style={styles.slug}>/{org.slug}</Text>
        {org.description ? (
          <Text style={styles.desc}>{org.description}</Text>
        ) : null}
      </View>

      {primaryChat ? (
        <View style={styles.chatBox}>
          <Text style={styles.chatTitle}>{primaryChat.name || '募集チャット'}</Text>
          {primaryChat.description ? (
            <Text style={styles.chatDesc}>{primaryChat.description}</Text>
          ) : null}
          <Text style={styles.chatMeta}>
            {primaryChat.member_count}人 · {primaryChat.join_mode}
            {primaryChat.membership_status !== 'none'
              ? ` · ${primaryChat.membership_status}`
              : ''}
          </Text>
          <View style={styles.actionRow}>
            {primaryChat.can_join || primaryChat.can_apply ? (
              <Pressable
                style={[
                  styles.primaryBtn,
                  joinMutation.isPending && styles.disabled,
                ]}
                disabled={joinMutation.isPending || status !== 'authenticated'}
                onPress={() => {
                  if (status !== 'authenticated') {
                    router.push('/login');
                    return;
                  }
                  joinMutation.mutate(primaryChat);
                }}
              >
                <Text style={styles.primaryBtnText}>
                  {primaryChat.can_apply ? '参加申請' : '参加する'}
                </Text>
              </Pressable>
            ) : null}
            {primaryChat.can_leave ? (
              <Pressable
                style={[
                  styles.outlineBtn,
                  leaveMutation.isPending && styles.disabled,
                ]}
                disabled={leaveMutation.isPending}
                onPress={() => leaveMutation.mutate(primaryChat)}
              >
                <Text style={styles.outlineBtnText}>退出</Text>
              </Pressable>
            ) : null}
            {primaryChat.room_id ? (
              <Pressable
                style={styles.outlineBtn}
                onPress={() =>
                  router.push(`/organizations/chat/${primaryChat.room_id}`)
                }
              >
                <Text style={styles.outlineBtnText}>チャットを開く</Text>
              </Pressable>
            ) : null}
          </View>
          {actionError ? <Text style={styles.error}>{actionError}</Text> : null}
        </View>
      ) : (
        <Text style={styles.hint}>公開中の募集チャットはありません</Text>
      )}

      <View style={styles.tabs}>
        {(
          [
            ['posts', '投稿'],
            ['events', 'イベント'],
            ['chat', 'チャット'],
          ] as const
        ).map(([key, label]) => (
          <Pressable
            key={key}
            style={[styles.tab, tab === key && styles.tabActive]}
            onPress={() => setTab(key)}
          >
            <Text style={[styles.tabText, tab === key && styles.tabTextActive]}>
              {label}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  ) : null;

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <Stack.Screen options={{ title: org?.name || '団体' }} />
      {!slug ? (
        <Text style={styles.error}>スラッグが不正です</Text>
      ) : detailQuery.isPending && !org ? (
        <View style={styles.center}>
          <ActivityIndicator color={brand.wine} />
        </View>
      ) : detailQuery.isError && !org ? (
        <View style={styles.center}>
          <Text style={styles.error}>団体を読み込めませんでした</Text>
          <Pressable style={styles.primaryBtn} onPress={() => void detailQuery.refetch()}>
            <Text style={styles.primaryBtnText}>再試行</Text>
          </Pressable>
        </View>
      ) : tab === 'posts' ? (
        <FlashList
          data={posts}
          keyExtractor={timelinePostKey}
          ListHeaderComponent={header}
          ListEmptyComponent={
            postsQuery.isPending ? (
              <ActivityIndicator color={brand.wine} style={{ margin: spacing.lg }} />
            ) : (
              <Text style={styles.empty}>投稿はまだありません</Text>
            )
          }
          renderItem={({ item }: { item: TimelinePost }) => (
            <FeedPostCard
              post={item}
              onPressPost={(p) => router.push(`/posts/${p.id}`)}
            />
          )}
        />
      ) : tab === 'events' ? (
        <FlashList
          data={events}
          keyExtractor={(item: OrganizationEventCard) => `event-${item.id}`}
          ListHeaderComponent={header}
          ListEmptyComponent={
            eventsQuery.isPending ? (
              <ActivityIndicator color={brand.wine} style={{ margin: spacing.lg }} />
            ) : (
              <Text style={styles.empty}>イベントはまだありません</Text>
            )
          }
          renderItem={({ item }: { item: OrganizationEventCard }) => (
            <View style={styles.eventRow}>
              <Text style={styles.eventTitle}>{item.title}</Text>
              <Text style={styles.eventMeta}>
                {[item.starts_at?.slice(0, 16)?.replace('T', ' '), item.location]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
              {item.description ? (
                <Text style={styles.eventDesc} numberOfLines={3}>
                  {item.description}
                </Text>
              ) : null}
            </View>
          )}
        />
      ) : (
        <FlashList
          data={chats.length ? chats : primaryChat ? [primaryChat] : []}
          keyExtractor={(item: RecruitingChatSummary) => `chat-${item.id}`}
          ListHeaderComponent={header}
          ListEmptyComponent={
            <Text style={styles.empty}>募集チャットはありません</Text>
          }
          renderItem={({ item }: { item: RecruitingChatSummary }) => (
            <View style={styles.eventRow}>
              <Text style={styles.eventTitle}>{item.name || 'チャット'}</Text>
              <Text style={styles.eventMeta}>
                {item.member_count}人 · {item.join_mode} · {item.membership_status}
              </Text>
              <View style={styles.actionRow}>
                {(item.can_join || item.can_apply) && (
                  <Pressable
                    style={styles.primaryBtn}
                    onPress={() => {
                      if (status !== 'authenticated') {
                        router.push('/login');
                        return;
                      }
                      joinMutation.mutate(item);
                    }}
                  >
                    <Text style={styles.primaryBtnText}>
                      {item.can_apply ? '申請' : '参加'}
                    </Text>
                  </Pressable>
                )}
                {item.room_id ? (
                  <Pressable
                    style={styles.outlineBtn}
                    onPress={() =>
                      router.push(`/organizations/chat/${item.room_id}`)
                    }
                  >
                    <Text style={styles.outlineBtnText}>開く</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: brand.canvas },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    padding: spacing.lg,
  },
  headerBlock: { paddingBottom: spacing.sm },
  hero: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    gap: spacing.xs,
    alignItems: 'center',
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: radii.pill,
    backgroundColor: brand.wine,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  avatarText: { color: '#fff', fontWeight: '700', fontSize: 24 },
  name: { ...typography.title, color: brand.ink, textAlign: 'center' },
  slug: { ...typography.meta, color: brand.muted },
  desc: {
    ...typography.body,
    color: brand.ink,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
  chatBox: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.md,
    padding: spacing.md,
    backgroundColor: brand.surface,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: brand.border,
    gap: spacing.xs,
  },
  chatTitle: { ...typography.body, fontWeight: '700', color: brand.ink },
  chatDesc: { ...typography.meta, color: brand.muted },
  chatMeta: { ...typography.meta, color: brand.muted },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm },
  primaryBtn: {
    backgroundColor: brand.wine,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
  },
  primaryBtnText: { color: '#fff', fontWeight: '700' },
  outlineBtn: {
    borderWidth: 1,
    borderColor: brand.wine,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
  },
  outlineBtnText: { color: brand.wine, fontWeight: '700' },
  disabled: { opacity: 0.5 },
  tabs: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  tab: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.sm,
    backgroundColor: brand.surface,
  },
  tabActive: { backgroundColor: brand.wineSoft },
  tabText: { ...typography.meta, color: brand.muted, fontWeight: '600' },
  tabTextActive: { color: brand.wine },
  eventRow: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: brand.border,
    backgroundColor: brand.surface,
    gap: 4,
  },
  eventTitle: { ...typography.body, fontWeight: '700', color: brand.ink },
  eventMeta: { ...typography.meta, color: brand.muted },
  eventDesc: { ...typography.meta, color: brand.ink },
  empty: {
    ...typography.body,
    color: brand.muted,
    textAlign: 'center',
    padding: spacing.xl,
  },
  hint: {
    ...typography.meta,
    color: brand.muted,
    textAlign: 'center',
    marginTop: spacing.md,
  },
  error: { ...typography.meta, color: brand.danger, textAlign: 'center' },
});
