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
import { brand, radii, spacing, typography } from '@/constants/theme';
import type { ProfilePayload, TimelinePost } from '@/src/api/contracts';
import { startDm } from '@/src/api/dm';
import {
  fetchProfile,
  fetchProfilePosts,
  toggleBlock,
  toggleFollow,
} from '@/src/api/profile';
import { queryKeys } from '@/src/api/queryKeys';
import { timelinePostKey } from '@/src/api/timeline';
import { useAuth } from '@/src/auth/AuthProvider';

export default function ProfileScreen() {
  const rawId = useLocalSearchParams<{ id: string }>().id;
  const profileId = Number(rawId);
  const { me, status } = useAuth();
  const userId = me?.user?.id ?? null;
  const queryClient = useQueryClient();
  const [dmBusy, setDmBusy] = useState(false);
  const [dmError, setDmError] = useState<string | null>(null);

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
      Boolean(profileQuery.data?.can_view_content),
    queryFn: ({ signal }) => fetchProfilePosts(profileId, { signal }),
    staleTime: 30_000,
  });

  const profile = profileQuery.data;
  const posts = postsQuery.data ?? [];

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
        <Text style={styles.section}>投稿</Text>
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
  section: {
    ...typography.meta,
    color: brand.muted,
    fontWeight: '700',
  },
  empty: {
    ...typography.meta,
    color: brand.muted,
    textAlign: 'center',
    paddingVertical: spacing.xl,
  },
  footer: { paddingVertical: spacing.xl, alignItems: 'center' },
  error: { ...typography.section, color: brand.danger, textAlign: 'center' },
  retry: {
    backgroundColor: brand.wine,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radii.sm,
  },
  retryText: { color: '#fff', fontWeight: '700' },
});
