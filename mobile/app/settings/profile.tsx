import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { brand, radii, spacing, typography } from '@/constants/theme';
import type { ComposeImageAsset } from '@/src/api/contracts';
import { fetchMeProfile, patchMeProfile } from '@/src/api/profile';
import { queryKeys } from '@/src/api/queryKeys';
import { useAuth } from '@/src/auth/AuthProvider';

async function pickAvatarSafe(): Promise<ComposeImageAsset | null> {
  try {
    const ImagePicker = await import('expo-image-picker');
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) return null;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.85,
      allowsEditing: true,
      aspect: [1, 1],
    });
    if (result.canceled || !result.assets?.[0]?.uri) return null;
    const asset = result.assets[0];
    return {
      uri: asset.uri,
      name: asset.fileName ?? 'avatar.jpg',
      type: asset.mimeType ?? 'image/jpeg',
    };
  } catch {
    return null;
  }
}

export default function ProfileSettingsScreen() {
  const { status, me } = useAuth();
  const userId = me?.user?.id ?? null;
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [bio, setBio] = useState('');
  const [username, setUsername] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [avatarAsset, setAvatarAsset] = useState<ComposeImageAsset | null>(null);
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
    setAvatarUrl(profile.avatar_url || '');
    setHydrated(true);
  }, [meQuery.data, hydrated]);

  const onPickAvatar = useCallback(async () => {
    const picked = await pickAvatarSafe();
    if (!picked) return;
    setAvatarAsset(picked);
    setAvatarUrl(picked.uri);
  }, []);

  const saveMutation = useMutation({
    mutationFn: () =>
      patchMeProfile(
        {
          name: name.trim(),
          bio,
          user_id: username.trim().replace(/^@/, ''),
        },
        { avatar: avatarAsset }
      ),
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
          <Field label="アバター">
            <Pressable style={styles.avatarPick} onPress={() => void onPickAvatar()}>
              {avatarUrl ? (
                <Image source={{ uri: avatarUrl }} style={styles.avatarImage} />
              ) : (
                <View style={styles.avatarFallback}>
                  <Text style={styles.avatarFallbackText}>
                    {(name || '?').slice(0, 1)}
                  </Text>
                </View>
              )}
              <Text style={styles.avatarHint}>画像を変更（multipart）</Text>
            </Pressable>
          </Field>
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
  avatarPick: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatarImage: {
    width: 64,
    height: 64,
    borderRadius: radii.pill,
    backgroundColor: brand.wineSoft,
  },
  avatarFallback: {
    width: 64,
    height: 64,
    borderRadius: radii.pill,
    backgroundColor: brand.wine,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarFallbackText: { color: '#fff', fontWeight: '700', fontSize: 22 },
  avatarHint: { ...typography.meta, color: brand.wine, fontWeight: '700' },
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
