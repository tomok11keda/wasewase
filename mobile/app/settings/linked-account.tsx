import { router } from 'expo-router';
import { useEffect, useState } from 'react';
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
import { useAuth } from '@/src/auth/AuthProvider';
import {
  canAddLinkedProfile,
  linkedProfileMax,
} from '@/src/features/linkedProfiles/linkedProfiles';

/** SPA LinkedAccountCreatePage parity — native JWT create + switch. */
export default function LinkedAccountCreateScreen() {
  const { me, status, changeProfile, profileBusy } = useAuth();
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const maxProfiles = linkedProfileMax(me);

  useEffect(() => {
    if (status === 'bootstrapping') return;
    if (status !== 'authenticated') {
      router.replace('/login');
      return;
    }
    if (!canAddLinkedProfile(me)) {
      router.replace('/settings');
    }
  }, [status, me]);

  const onSubmit = async () => {
    if (profileBusy) return;
    setError(null);
    try {
      await changeProfile({
        type: 'create',
        username: username.trim(),
        displayName: displayName.trim(),
      });
      router.replace('/');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'アカウントを追加できませんでした。'
      );
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['left', 'right', 'bottom']}>
      <ScrollView
        contentContainerStyle={styles.body}
        contentInsetAdjustmentBehavior="automatic"
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.sub}>サブアカウントを作成できます</Text>
        <View style={styles.points}>
          <Text style={styles.point}>・大学メールの再認証は不要です</Text>
          <Text style={styles.point}>・新しいパスワードの設定も不要です</Text>
          <Text style={styles.point}>
            ・1人{maxProfiles}アカウントまで作成できます
          </Text>
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Text style={styles.label}>ユーザー名</Text>
        <TextInput
          style={styles.input}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="username"
          placeholder="例）wase_sub"
          placeholderTextColor={brand.muted}
          value={username}
          onChangeText={setUsername}
          editable={!profileBusy}
        />
        <Text style={styles.label}>表示名</Text>
        <TextInput
          style={styles.input}
          autoComplete="nickname"
          placeholder="例）わせわせサブ"
          placeholderTextColor={brand.muted}
          value={displayName}
          onChangeText={setDisplayName}
          editable={!profileBusy}
        />
        <Pressable
          style={[styles.submit, profileBusy && styles.submitDisabled]}
          disabled={profileBusy || !username.trim() || !displayName.trim()}
          onPress={() => void onSubmit()}
        >
          {profileBusy ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.submitText}>
              アカウントを追加して切り替える
            </Text>
          )}
        </Pressable>
        <Text style={styles.footnote}>
          アイコンは追加後にプロフィール設定から変更できます。
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: brand.canvas },
  body: { padding: spacing.lg, gap: spacing.sm },
  sub: { ...typography.body, color: brand.muted, marginBottom: spacing.sm },
  points: { gap: 4, marginBottom: spacing.md },
  point: { ...typography.meta, color: brand.ink },
  error: { ...typography.meta, color: brand.danger },
  label: { ...typography.meta, color: brand.muted, fontWeight: '700' },
  input: {
    backgroundColor: brand.surface,
    borderWidth: 1,
    borderColor: brand.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    color: brand.ink,
    ...typography.body,
  },
  submit: {
    marginTop: spacing.md,
    backgroundColor: brand.wine,
    borderRadius: radii.md,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  submitDisabled: { opacity: 0.6 },
  submitText: { color: '#fff', fontWeight: '700' },
  footnote: { ...typography.meta, color: brand.muted, marginTop: spacing.sm },
});
