import { FlashList } from '@shopify/flash-list';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FeedPostCard } from '@/components/FeedPostCard';
import { TimetableReadOnlyGrid } from '@/components/TimetableReadOnlyGrid';
import { brand, radii, spacing, typography } from '@/constants/theme';
import type { ProfilePayload, TimelinePost } from '@/src/api/contracts';
import { ApiClientError } from '@/src/api/client';
import { startDm } from '@/src/api/dm';
import {
  fetchProfile,
  fetchProfilePosts,
  toggleBlock,
  toggleFollow,
} from '@/src/api/profile';
import { queryKeys } from '@/src/api/queryKeys';
import { fetchUserTimetableSlots } from '@/src/api/timetable';
import { timelinePostKey } from '@/src/api/timeline';
import { useAuth } from '@/src/auth/AuthProvider';

type ProfileTab = 'posts' | 'timetable';

function isPrivateTimetableError(err: unknown): boolean {
  if (err instanceof ApiClientError) {
    return err.code === 'private' || err.message === 'private';
  }
  if (err instanceof Error) {
    return err.message === 'private' || (err as { code?: string }).code === 'private';
  }
  return false;
}

export default function ProfileScreen() {
  const rawId = useLocalSearchParams<{ id: string }>().id;
  const profileId = Number(rawId);
  const { me, status } = useAuth();
  const userId = me?.user?.id ?? null;
  const queryClient = useQueryClient();
  const [dmBusy, setDmBusy] = useState(false);
  const [dmError, setDmError] = useState<string | null>(null);
  const [tab, setTab] = useState<ProfileTab>('posts');

  const profileQuery = useQuery({
    queryKey: queryKeys.profile(profileId, userId),
    enabled:
      Number.isFinite(profileId) && profileId > 0 && status !== 'bootstrapping',
    queryFn: ({ signal }) => fetchProfile(profileId, { signal }),
    staleTime: 30_000,
  });

  const postsQuery = useQuery({
    queryKey: queryKeys.profilePosts(profileId, userId),
    enabled:
      Number.isFinite(profileId) &&
      profileId > 0 &&
      status !== 'bootstrapping' &&
      Boolean(profileQuery.data?.can_view_content) &&
      tab === 'posts',
    queryFn: ({ signal }) => fetchProfilePosts(profileId, { signal }),
    staleTime: 30_000,
  });

  const profile = profileQuery.data;
  const posts = postsQuery.data ?? [];
  const canViewTimetable = Boolean(profile?.can_view_timetable);
  const showOtherTimetable =
    tab === 'timetable' &&
    Boolean(profile) &&
    !profile?.is_own &&
    canViewTimetable &&
    status === 'authenticated';

  const timetableQuery = useQuery({
    queryKey: queryKeys.timetableUserSlots(profileId, userId),
    enabled:
      Number.isFinite(profileId) &&
      profileId > 0 &&
      showOtherTimetable,
    queryFn: ({ signal }) => fetchUserTimetableSlots(profileId, { signal }),
    staleTime: 15_000,
    retry: (count, err) => {
      if (isPrivateTimetableError(err)) return false;
      return count < 2;
    },
  });

  const blockMutation = useMutation({
    mutationFn: () => toggleBlock(profileId),
    onSuccess: (result) => {
      queryClient.setQueryData<ProfilePayload>(
        queryKeys.profile(profileId, userId),
        (old) =>
          old
            ? {
                ...old,
                is_blocked: result.is_blocked,
                can_send_dm: result.is_blocked ? false : old.can_send_dm,
                follow_state: result.is_blocked ? 'blocked' : old.follow_state,
                is_following: result.is_blocked ? false : old.is_following,
              }
            : old
      );
    },
  });

  const followMutation = useMutation({
    mutationFn: () => toggleFollow(profileId),
    onMutate: async () => {
      await queryClient.cancelQueries({
        queryKey: queryKeys.profile(profileId, userId),
      });
      const prev = queryClient.getQueryData<ProfilePayload>(
        queryKeys.profile(profileId, userId)
      );
      if (prev && !prev.is_own) {
        const nextFollowing = !prev.is_following;
        queryClient.setQueryData<ProfilePayload>(
          queryKeys.profile(profileId, userId),
          {
            ...prev,
            is_following: nextFollowing,
            follow_state: nextFollowing ? 'following' : 'none',
            stats: {
              ...prev.stats,
              follower_count: nextFollowing
                ? prev.stats.follower_count + 1
                : Math.max(0, prev.stats.follower_count - 1),
            },
          }
        );
      }
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) {
        queryClient.setQueryData(queryKeys.profile(profileId, userId), ctx.prev);
      }
    },
    onSuccess: (result) => {
      queryClient.setQueryData<ProfilePayload>(
        queryKeys.profile(profileId, userId),
        (old) =>
          old
            ? {
                ...old,
                is_following: result.is_following,
                follow_state: result.follow_state,
                stats: {
                  ...old.stats,
                  follower_count: result.follower_count,
                },
              }
            : old
      );
    },
  });

  const renderItem = useCallback(
    ({ item }: { item: TimelinePost }) => (
      <FeedPostCard
        post={item}
        onPressPost={(p) => router.push(`/posts/${p.id}`)}
        onPressAuthor={() => undefined}
      />
    ),
    []
  );

  if (!Number.isFinite(profileId) || profileId <= 0) {
    return (
      <SafeAreaView style={styles.safe}>
        <Text style={styles.error}>ユーザーIDが不正です</Text>
      </SafeAreaView>
    );
  }

  const header = profile ? (
    <View style={styles.headerBlock}>
      <View style={styles.hero}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>
            {profile.user.initial || profile.user.display_name.slice(0, 1)}
          </Text>
        </View>
        <Text style={styles.name}>{profile.user.display_name}</Text>
        <Text style={styles.handle}>@{profile.user.username}</Text>
        {profile.user.department_grade ? (
          <Text style={styles.meta}>{profile.user.department_grade}</Text>
        ) : null}
        {profile.user.bio ? (
          <Text style={styles.bio}>{profile.user.bio}</Text>
        ) : null}
      </View>

      <View style={styles.stats}>
        <Stat label="投稿" value={profile.stats.post_count} />
        <Stat label="フォロワー" value={profile.stats.follower_count} />
        <Stat label="フォロー" value={profile.stats.following_count} />
      </View>

      {profile.is_own ? (
        <View style={styles.actionRow}>
          <Pressable
            style={styles.followBtn}
            onPress={() => router.push('/settings/profile')}
          >
            <Text style={styles.followBtnText}>プロフィールを編集</Text>
          </Pressable>
          <Pressable
            style={styles.dmBtn}
            onPress={() => router.push('/settings')}
          >
            <Text style={styles.dmBtnText}>設定</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.actionCol}>
          <View style={styles.actionRow}>
            <Pressable
              style={[
                styles.followBtn,
                profile.is_following && styles.followingBtn,
                followMutation.isPending && styles.disabled,
              ]}
              disabled={followMutation.isPending || status !== 'authenticated'}
              onPress={() => {
                if (status !== 'authenticated') {
                  router.push('/login');
                  return;
                }
                followMutation.mutate();
              }}
            >
              <Text
                style={[
                  styles.followBtnText,
                  profile.is_following && styles.followingBtnText,
                ]}
              >
                {profile.follow_state === 'requested'
                  ? 'リクエスト中'
                  : profile.is_following
                    ? 'フォロー中'
                    : 'フォロー'}
              </Text>
            </Pressable>
            {profile.can_send_dm ? (
              <Pressable
                style={[styles.dmBtn, dmBusy && styles.disabled]}
                disabled={dmBusy}
                onPress={() => {
                  if (status !== 'authenticated') {
                    router.push('/login');
                    return;
                  }
                  void (async () => {
                    setDmBusy(true);
                    setDmError(null);
                    try {
                      if (profile.dm_room_id) {
                        router.push(`/dm/${profile.dm_room_id}`);
                        return;
                      }
                      const result = await startDm(profile.user.id);
                      router.push(`/dm/${result.room_id}`);
                    } catch (err) {
                      setDmError(
                        err instanceof Error
                          ? err.message
                          : 'メッセージを開始できませんでした'
                      );
                    } finally {
                      setDmBusy(false);
                    }
                  })();
                }}
              >
                <Text style={styles.dmBtnText}>
                  {dmBusy ? '開いています…' : 'メッセージ'}
                </Text>
              </Pressable>
            ) : null}
          </View>
          <Pressable
            style={[styles.blockBtn, blockMutation.isPending && styles.disabled]}
            disabled={blockMutation.isPending || status !== 'authenticated'}
            onPress={() => {
              if (status !== 'authenticated') {
                router.push('/login');
                return;
              }
              Alert.alert(
                profile.is_blocked ? 'ブロック解除' : 'ブロック',
                profile.is_blocked
                  ? 'このユーザーのブロックを解除しますか？'
                  : 'このユーザーをブロックしますか？',
                [
                  { text: 'キャンセル', style: 'cancel' },
                  {
                    text: profile.is_blocked ? '解除する' : 'ブロックする',
                    style: profile.is_blocked ? 'default' : 'destructive',
                    onPress: () => blockMutation.mutate(),
                  },
                ]
              );
            }}
          >
            <Text style={styles.blockBtnText}>
              {profile.is_blocked ? 'ブロック解除' : 'ブロック'}
            </Text>
          </Pressable>
        </View>
      )}
      {dmError ? <Text style={styles.dmError}>{dmError}</Text> : null}

      {profile.is_private && !profile.can_view_content ? (
        <Text style={styles.lock}>非公開アカウントです</Text>
      ) : (
        <View style={styles.tabs} accessibilityRole="tablist">
          <Pressable
            style={[styles.tab, tab === 'posts' && styles.tabActive]}
            onPress={() => setTab('posts')}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === 'posts' }}
          >
            <Text
              style={[styles.tabText, tab === 'posts' && styles.tabTextActive]}
            >
              投稿
            </Text>
          </Pressable>
          <Pressable
            style={[styles.tab, tab === 'timetable' && styles.tabActive]}
            onPress={() => setTab('timetable')}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === 'timetable' }}
          >
            <Text
              style={[
                styles.tabText,
                tab === 'timetable' && styles.tabTextActive,
              ]}
            >
              時間割
            </Text>
          </Pressable>
        </View>
      )}
    </View>
  ) : null;

  const timetablePanel = profile ? (
    <View style={styles.timetablePanel}>
      {profile.is_own ? (
        <View style={styles.timetableOwn}>
          <Text style={styles.emptyTitle}>自分の時間割</Text>
          <Text style={styles.empty}>
            編集・公開設定は下部タブの「時間割」で行います。他ユーザーの閲覧専用画面とは区別されています。
          </Text>
          <Pressable
            style={styles.retry}
            onPress={() => router.push('/(tabs)/timetable')}
          >
            <Text style={styles.retryText}>自分の時間割を開く</Text>
          </Pressable>
        </View>
      ) : status !== 'authenticated' ? (
        <Text style={styles.empty}>
          他の人の時間割はログイン後に表示されます。
        </Text>
      ) : !profile.can_view_timetable ? (
        <Text style={styles.empty}>このユーザーの時間割は非公開です。</Text>
      ) : timetableQuery.isPending && !timetableQuery.data ? (
        <View style={styles.footer}>
          <ActivityIndicator color={brand.wine} />
        </View>
      ) : timetableQuery.isError &&
        isPrivateTimetableError(timetableQuery.error) ? (
        <Text style={styles.empty}>このユーザーの時間割は非公開です。</Text>
      ) : timetableQuery.isError && !timetableQuery.data ? (
        <View style={styles.footer}>
          <Text style={styles.error}>時間割を読み込めませんでした</Text>
          <Pressable
            style={styles.retry}
            onPress={() => void timetableQuery.refetch()}
          >
            <Text style={styles.retryText}>再試行</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.timetableEmbed}>
          <View style={styles.timetableMeta}>
            <Text style={styles.section}>
              {timetableQuery.data?.owner.display_name ||
                profile.user.display_name}
              の時間割
            </Text>
            <View style={styles.publicBadge}>
              <Text style={styles.publicBadgeText}>公開中 · 閲覧のみ</Text>
            </View>
          </View>
          <TimetableReadOnlyGrid slots={timetableQuery.data?.slots ?? {}} />
          <Pressable
            style={styles.openFull}
            onPress={() =>
              router.push({
                pathname: '/timetable/user/[userPk]',
                params: { userPk: profileId },
              })
            }
          >
            <Text style={styles.openFullText}>全画面で見る</Text>
          </Pressable>
        </View>
      )}
    </View>
  ) : null;

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      {profileQuery.isPending && !profile ? (
        <View style={styles.center}>
          <ActivityIndicator color={brand.wine} />
        </View>
      ) : profileQuery.isError && !profile ? (
        <View style={styles.center}>
          <Text style={styles.error}>プロフィールを読み込めませんでした</Text>
          <Pressable
            style={styles.retry}
            onPress={() => void profileQuery.refetch()}
          >
            <Text style={styles.retryText}>再試行</Text>
          </Pressable>
        </View>
      ) : profile ? (
        profile.is_private && !profile.can_view_content ? (
          <View style={styles.body}>{header}</View>
        ) : tab === 'timetable' ? (
          <FlashList
            data={[]}
            renderItem={() => null}
            ListHeaderComponent={
              <View>
                {header}
                {timetablePanel}
              </View>
            }
            contentContainerStyle={styles.list}
          />
        ) : (
          <FlashList
            data={posts}
            keyExtractor={timelinePostKey}
            renderItem={renderItem}
            ListHeaderComponent={header}
            ListEmptyComponent={
              postsQuery.isPending ? (
                <View style={styles.footer}>
                  <ActivityIndicator color={brand.wine} />
                </View>
              ) : (
                <Text style={styles.empty}>まだ投稿がありません</Text>
              )
            }
            contentContainerStyle={styles.list}
            drawDistance={250}
          />
        )
      ) : null}
    </SafeAreaView>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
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
  body: { padding: spacing.lg, gap: spacing.lg },
  list: { paddingBottom: spacing.xxl },
  headerBlock: { padding: spacing.lg, gap: spacing.lg },
  hero: { alignItems: 'center', gap: spacing.sm },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: radii.pill,
    backgroundColor: brand.wine,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#fff', fontSize: 28, fontWeight: '700' },
  name: { ...typography.title, color: brand.ink },
  handle: { ...typography.meta, color: brand.muted },
  meta: { ...typography.meta, color: brand.muted },
  bio: {
    ...typography.body,
    color: brand.ink,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
  stats: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    backgroundColor: brand.surface,
    borderRadius: radii.md,
    paddingVertical: spacing.md,
  },
  stat: { alignItems: 'center' },
  statValue: { ...typography.section, color: brand.ink },
  statLabel: { ...typography.meta, color: brand.muted },
  actionCol: { gap: spacing.sm },
  actionRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  blockBtn: {
    alignSelf: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  blockBtnText: { ...typography.meta, color: brand.danger, fontWeight: '700' },
  followBtn: {
    alignSelf: 'center',
    backgroundColor: brand.wine,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
  },
  followBtnText: { color: '#fff', fontWeight: '700' },
  followingBtn: {
    backgroundColor: brand.wineSoft,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: brand.wine,
  },
  followingBtnText: { color: brand.wine },
  dmBtn: {
    alignSelf: 'center',
    backgroundColor: brand.surface,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: brand.wine,
  },
  dmBtnText: { color: brand.wine, fontWeight: '700' },
  dmError: {
    ...typography.meta,
    color: brand.danger,
    textAlign: 'center',
  },
  disabled: { opacity: 0.5 },
  lock: { ...typography.body, color: brand.muted, textAlign: 'center' },
  tabs: {
    flexDirection: 'row',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: brand.border,
    gap: spacing.md,
  },
  tab: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabActive: { borderBottomColor: brand.wine },
  tabText: { ...typography.meta, color: brand.muted, fontWeight: '700' },
  tabTextActive: { color: brand.wine },
  section: {
    ...typography.meta,
    color: brand.muted,
    fontWeight: '700',
  },
  timetablePanel: { paddingBottom: spacing.lg },
  timetableOwn: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xl,
    gap: spacing.sm,
    alignItems: 'center',
  },
  timetableEmbed: { gap: spacing.sm },
  timetableMeta: {
    paddingHorizontal: spacing.lg,
    gap: spacing.xs,
  },
  publicBadge: {
    alignSelf: 'flex-start',
    backgroundColor: brand.wineSoft,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.sm,
  },
  publicBadgeText: {
    ...typography.meta,
    color: brand.wine,
    fontWeight: '700',
  },
  openFull: {
    alignSelf: 'center',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  openFullText: { ...typography.meta, color: brand.wine, fontWeight: '700' },
  emptyTitle: {
    ...typography.section,
    color: brand.ink,
    textAlign: 'center',
  },
  empty: {
    ...typography.meta,
    color: brand.muted,
    textAlign: 'center',
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
  },
  footer: {
    paddingVertical: spacing.xl,
    alignItems: 'center',
    gap: spacing.sm,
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
