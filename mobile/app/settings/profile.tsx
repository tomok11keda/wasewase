import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { brand, radii, spacing, typography } from '@/constants/theme';
import { fetchMeProfile, patchMeProfile } from '@/src/api/profile';
import { queryKeys } from '@/src/api/queryKeys';
import { useAuth } from '@/src/auth/AuthProvider';

export default function ProfileSettingsScreen() {
  const { status, me } = useAuth();
  const userId = me?.user?.id ?? null;
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [bio, setBio] = useState('');
  const [username, setUsername] = useState('');
  const [hydrated, setHydrated] = useState(false);

  const meQuery = useQuery({
    queryKey: queryKeys.meProfile(userId),
    enabled: status === 'authenticated' && userId != null,
    queryFn: ({ signal }) => fetchMeProfile({ signal }),
  });

  useEffect(() => {
    const profile = meQuery.data?.profile;
    if (!profile || hydrated) return;
    setName(profile.name || profile.display_name || '');
    setBio(profile.bio || '');
    setUsername(profile.username || '');
    setHydrated(true);
  }, [meQuery.data, hydrated]);

  const saveMutation = useMutation({
    mutationFn: () =>
      patchMeProfile({
        name: name.trim(),
        bio,
        user_id: username.trim().replace(/^@/, ''),
      }),
    onSuccess: async (payload) => {
      queryClient.setQueryData(queryKeys.meProfile(userId), payload);
      if (userId != null) {
        await queryClient.invalidateQueries({
          queryKey: queryKeys.profile(userId, userId),
        });
      }
      router.back();
    },
  });

  if (status !== 'authenticated') {
    return (
      <SafeAreaView style={styles.safe} edges={['bottom']}>
        <Stack.Screen options={{ title: 'プロフィール設定' }} />
        <View style={styles.center}>
          <Text style={styles.hint}>編集するにはログインが必要です</Text>
          <Pressable style={styles.save} onPress={() => router.push('/login')}>
            <Text style={styles.saveText}>ログイン</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <Stack.Screen options={{ title: 'プロフィール設定' }} />
      {meQuery.isPending && !hydrated ? (
        <View style={styles.center}>
          <ActivityIndicator color={brand.wine} />
        </View>
      ) : meQuery.isError && !hydrated ? (
        <View style={styles.center}>
          <Text style={styles.error}>読み込みに失敗しました</Text>
          <Pressable style={styles.save} onPress={() => void meQuery.refetch()}>
            <Text style={styles.saveText}>再試行</Text>
          </Pressable>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
          <Field label="表示名">
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              placeholder="表示名"
              placeholderTextColor={brand.muted}
            />
          </Field>
          <Field label="ユーザー名">
            <TextInput
              style={styles.input}
              value={username}
              onChangeText={setUsername}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="username"
              placeholderTextColor={brand.muted}
            />
          </Field>
          <Field label="自己紹介">
            <TextInput
              style={[styles.input, styles.bio]}
              value={bio}
              onChangeText={setBio}
              multiline
              placeholder="ひとこと"
              placeholderTextColor={brand.muted}
            />
          </Field>

          <Pressable
            style={[
              styles.save,
              (saveMutation.isPending || !name.trim()) && styles.disabled,
            ]}
            disabled={saveMutation.isPending || !name.trim()}
            onPress={() => saveMutation.mutate()}
          >
            {saveMutation.isPending ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.saveText}>保存</Text>
            )}
          </Pressable>

          {saveMutation.isError ? (
            <Text style={styles.error}>
              {saveMutation.error instanceof Error
                ? saveMutation.error.message
                : '保存に失敗しました'}
            </Text>
          ) : null}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      {children}
    </View>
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
  form: { padding: spacing.lg, gap: spacing.lg },
  field: { gap: spacing.xs },
  label: { ...typography.meta, color: brand.muted, fontWeight: '700' },
  input: {
    backgroundColor: brand.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: brand.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    ...typography.body,
    color: brand.ink,
  },
  bio: { minHeight: 100, textAlignVertical: 'top' },
  save: {
    backgroundColor: brand.wine,
    borderRadius: radii.md,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  saveText: { color: '#fff', fontWeight: '700' },
  disabled: { opacity: 0.4 },
  hint: { ...typography.meta, color: brand.muted, textAlign: 'center' },
  error: { ...typography.meta, color: brand.danger, textAlign: 'center' },
});
