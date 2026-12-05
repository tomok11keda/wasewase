import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { brand, radii, spacing, typography } from '@/constants/theme';
import { fetchProfile } from '@/src/api/profile';
import { queryKeys } from '@/src/api/queryKeys';
import { useAuth } from '@/src/auth/AuthProvider';

export default function ProfileScreen() {
  const rawId = useLocalSearchParams<{ id: string }>().id;
  const profileId = Number(rawId);
  const { me, status } = useAuth();
  const userId = me?.user?.id ?? null;

  const profileQuery = useQuery({
    queryKey: queryKeys.profile(profileId, userId),
    enabled:
      Number.isFinite(profileId) && profileId > 0 && status !== 'bootstrapping',
    queryFn: ({ signal }) => fetchProfile(profileId, { signal }),
    staleTime: 30_000,
  });

  const profile = profileQuery.data;

  if (!Number.isFinite(profileId) || profileId <= 0) {
    return (
      <SafeAreaView style={styles.safe}>
        <Text style={styles.error}>ユーザーIDが不正です</Text>
      </SafeAreaView>
    );
  }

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
        <View style={styles.body}>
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

          {profile.is_private && !profile.can_view_content ? (
            <Text style={styles.lock}>非公開アカウントです</Text>
          ) : (
            <Text style={styles.hint}>
              フォロー・DM・投稿一覧は次マイルストーンで接続します
            </Text>
          )}

          <Pressable style={styles.back} onPress={() => router.back()}>
            <Text style={styles.backText}>戻る</Text>
          </Pressable>
        </View>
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
  lock: { ...typography.body, color: brand.muted, textAlign: 'center' },
  hint: { ...typography.meta, color: brand.muted, textAlign: 'center' },
  back: {
    alignSelf: 'center',
    backgroundColor: brand.wineSoft,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
  },
  backText: { ...typography.body, color: brand.wine, fontWeight: '700' },
  error: { ...typography.section, color: brand.danger, textAlign: 'center' },
  retry: {
    backgroundColor: brand.wine,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radii.sm,
  },
  retryText: { color: '#fff', fontWeight: '700' },
});
