import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { brand, spacing, typography } from '@/constants/theme';
import { apiConfig } from '@/src/api/config';
import { LOCAL_AUTH_DEMO } from '@/src/auth/localAuthMock';
import { useAuth } from '@/src/auth/AuthProvider';

const liveApi =
  apiConfig.allowLiveNetwork && !apiConfig.useNativeAuthMock;

export default function LoginScreen() {
  const { login, status, errorMessage, pendingToken, clearError } = useAuth();
  const [email, setEmail] = useState<string>(LOCAL_AUTH_DEMO.email);
  const [password, setPassword] = useState<string>(LOCAL_AUTH_DEMO.password);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (status !== 'authenticated') return;
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)');
  }, [status]);

  const onSubmit = async () => {
    clearError();
    setSubmitting(true);
    try {
      await login(email, password);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.hero}>
        <Text style={styles.brand}>わせわせ</Text>
        <Text style={styles.sub}>
          {liveApi
            ? `実APIログイン（${apiConfig.apiBaseUrl}）`
            : 'ネイティブログイン（ローカルモック）'}
        </Text>
      </View>

      <View style={styles.form}>
        <Text style={styles.label}>早稲田メール</Text>
        <TextInput
          style={styles.input}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          textContentType="username"
          value={email}
          onChangeText={setEmail}
          placeholder="example@waseda.jp"
          placeholderTextColor={brand.muted}
        />
        <Text style={styles.label}>パスワード</Text>
        <TextInput
          style={styles.input}
          secureTextEntry
          textContentType="password"
          value={password}
          onChangeText={setPassword}
          placeholder="••••••••"
          placeholderTextColor={brand.muted}
        />

        {errorMessage ? <Text style={styles.error}>{errorMessage}</Text> : null}
        {status === 'verification_required' ? (
          <Text style={styles.hint}>
            未認証アカウントです。OTP 画面は次フェーズで接続します
            {pendingToken ? '（pending_token 取得済み）' : ''}。
          </Text>
        ) : null}
        {status === 'offline' ? (
          <Text style={styles.hint}>オフラインです。接続を確認してください。</Text>
        ) : null}

        <Pressable
          style={[styles.cta, submitting && styles.ctaDisabled]}
          onPress={onSubmit}
          disabled={submitting}
        >
          {submitting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.ctaText}>ログイン</Text>
          )}
        </Pressable>

        <Text style={styles.demo}>
          {liveApi ? '開発アカウント' : 'デモ'}: {LOCAL_AUTH_DEMO.email} /{' '}
          {LOCAL_AUTH_DEMO.password}
          {liveApi ? '\n（seed と同じ資格情報）' : ''}
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: brand.canvas },
  hero: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    paddingBottom: spacing.lg,
    backgroundColor: brand.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: brand.border,
  },
  brand: { ...typography.title, color: brand.wine, fontSize: 32 },
  sub: { ...typography.meta, color: brand.muted, marginTop: spacing.xs },
  form: { padding: spacing.lg, gap: spacing.sm },
  label: { ...typography.meta, color: brand.ink, marginTop: spacing.sm },
  input: {
    borderWidth: 1,
    borderColor: brand.border,
    backgroundColor: brand.surface,
    borderRadius: 10,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    ...typography.body,
    color: brand.ink,
  },
  cta: {
    marginTop: spacing.lg,
    backgroundColor: brand.wine,
    borderRadius: 10,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  ctaDisabled: { opacity: 0.6 },
  ctaText: { ...typography.body, color: '#fff', fontWeight: '700' },
  error: { ...typography.meta, color: brand.danger, marginTop: spacing.sm },
  hint: { ...typography.meta, color: brand.muted, marginTop: spacing.xs },
  demo: { ...typography.meta, color: brand.muted, marginTop: spacing.lg },
});
