import { router } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { brand, radii, spacing, typography } from '@/constants/theme';
import { useAuth } from '@/src/auth/AuthProvider';
import {
  canAddLinkedProfile,
  linkedProfilesFromMe,
} from '@/src/features/linkedProfiles/linkedProfiles';

/**
 * SPA AccountSwitcher personal-profile slice (org actor switching is out of Phase C).
 */
export function LinkedProfileSwitcher() {
  const { me, changeProfile, profileBusy, errorMessage, clearError } = useAuth();
  const user = me?.user;
  const profiles = linkedProfilesFromMe(me);
  const [localError, setLocalError] = useState<string | null>(null);
  const showAdd = canAddLinkedProfile(me);

  if (!user) return null;

  const onSwitch = async (profileId: number) => {
    if (profileBusy || profileId === user.id) return;
    clearError();
    setLocalError(null);
    try {
      await changeProfile({ type: 'switch', userId: profileId });
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : '切り替えできませんでした。'
      );
    }
  };

  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>アカウントを切り替える</Text>
      {localError || errorMessage ? (
        <Text style={styles.error}>{localError || errorMessage}</Text>
      ) : null}
      {profiles.map((profile) => {
        const active = profile.id === user.id;
        return (
          <Pressable
            key={profile.id}
            style={[styles.item, active && styles.itemActive]}
            disabled={profileBusy}
            onPress={() => void onSwitch(profile.id)}
            accessibilityRole="button"
            accessibilityState={{ selected: active, disabled: profileBusy }}
          >
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {(profile.initial || profile.display_name || '?').slice(0, 1)}
              </Text>
            </View>
            <View style={styles.meta}>
              <Text style={styles.name} numberOfLines={1}>
                {profile.display_name}
              </Text>
              <Text style={styles.handle} numberOfLines={1}>
                @{profile.username}
              </Text>
            </View>
            {active ? <Text style={styles.check}>✓</Text> : null}
            {profileBusy && !active ? (
              <ActivityIndicator color={brand.wine} />
            ) : null}
          </Pressable>
        );
      })}
      {showAdd ? (
        <Pressable
          style={styles.add}
          disabled={profileBusy}
          onPress={() => router.push('/settings/linked-account')}
        >
          <Text style={styles.addText}>アカウントを追加</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs, marginBottom: spacing.md },
  title: {
    ...typography.meta,
    color: brand.muted,
    fontWeight: '700',
    marginBottom: spacing.xs,
  },
  error: { ...typography.meta, color: brand.danger, marginBottom: spacing.xs },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: brand.surface,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderWidth: 1,
    borderColor: brand.border,
  },
  itemActive: { borderColor: brand.wine },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: brand.canvas,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { ...typography.body, fontWeight: '700', color: brand.wine },
  meta: { flex: 1, minWidth: 0 },
  name: { ...typography.body, color: brand.ink, fontWeight: '600' },
  handle: { ...typography.meta, color: brand.muted },
  check: { color: brand.wine, fontWeight: '700', fontSize: 16 },
  add: {
    marginTop: spacing.xs,
    paddingVertical: spacing.sm,
    alignItems: 'center',
  },
  addText: { ...typography.body, color: brand.wine, fontWeight: '700' },
});
