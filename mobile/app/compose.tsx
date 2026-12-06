import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { brand, radii, spacing, typography } from '@/constants/theme';
import { createTimelinePost } from '@/src/api/compose';
import type { ComposeImageAsset } from '@/src/api/contracts';
import { queryKeys } from '@/src/api/queryKeys';
import { fetchQuotePreview } from '@/src/api/timelineActions';
import { useAuth } from '@/src/auth/AuthProvider';

async function pickImageSafe(): Promise<ComposeImageAsset | null> {
  try {
    // Optional native module — Expo Go includes it; fall back if unavailable.
    const ImagePicker = await import('expo-image-picker');
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      return null;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.85,
      allowsEditing: true,
    });
    if (result.canceled || !result.assets?.[0]?.uri) {
      return null;
    }
    const asset = result.assets[0];
    return {
      uri: asset.uri,
      name: asset.fileName ?? 'photo.jpg',
      type: asset.mimeType ?? 'image/jpeg',
    };
  } catch {
    return null;
  }
}

export default function ComposeScreen() {
  const { status, me } = useAuth();
  const userId = me?.user?.id ?? null;
  const queryClient = useQueryClient();
  const quoteParam = useLocalSearchParams<{ quote?: string }>().quote;
  const quotedPostId = Number(quoteParam);
  const hasQuote = Number.isFinite(quotedPostId) && quotedPostId > 0;
  const [body, setBody] = useState('');
  const [image, setImage] = useState<ComposeImageAsset | null>(null);
  const [pickerHint, setPickerHint] = useState<string | null>(null);

  const quoteQuery = useQuery({
    queryKey: ['quote-preview', quotedPostId, userId],
    enabled: hasQuote && status === 'authenticated',
    queryFn: ({ signal }) => fetchQuotePreview(quotedPostId, { signal }),
    staleTime: 60_000,
  });

  const composeMutation = useMutation({
    mutationFn: () =>
      createTimelinePost({
        body,
        image,
        quoted_post_id: hasQuote ? quotedPostId : null,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['home-timeline'],
      });
      if (userId != null) {
        await queryClient.invalidateQueries({
          queryKey: queryKeys.profilePosts(userId, userId),
        });
      }
      router.back();
    },
  });

  const onPickImage = useCallback(async () => {
    setPickerHint(null);
    const picked = await pickImageSafe();
    if (!picked) {
      setPickerHint('画像を選べませんでした（テキストのみで投稿できます）');
      return;
    }
    setImage(picked);
  }, []);

  if (status !== 'authenticated') {
    return (
      <SafeAreaView style={styles.safe} edges={['bottom']}>
        <Stack.Screen options={{ title: '投稿する' }} />
        <View style={styles.center}>
          <Text style={styles.hint}>投稿するにはログインが必要です</Text>
          <Pressable style={styles.primary} onPress={() => router.push('/login')}>
            <Text style={styles.primaryText}>ログイン</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const canSubmit =
    (body.trim().length > 0 || Boolean(image?.uri) || hasQuote) &&
    !composeMutation.isPending;

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <Stack.Screen options={{ title: hasQuote ? '引用する' : '投稿する' }} />
      <View style={styles.body}>
        {hasQuote ? (
          <View style={styles.quoteBox}>
            <Text style={styles.quoteLabel}>引用元</Text>
            {quoteQuery.isPending ? (
              <ActivityIndicator color={brand.wine} />
            ) : quoteQuery.data ? (
              <Text style={styles.quoteBody} numberOfLines={4}>
                {quoteQuery.data.author?.display_name
                  ? `${quoteQuery.data.author.display_name}: `
                  : ''}
                {quoteQuery.data.body}
              </Text>
            ) : (
              <Text style={styles.hint}>引用先を読み込めませんでした</Text>
            )}
          </View>
        ) : null}
        <TextInput
          style={styles.input}
          placeholder={hasQuote ? 'コメントを追加（任意）' : 'いまどうしてる？'}
          placeholderTextColor={brand.muted}
          value={body}
          onChangeText={setBody}
          multiline
          autoFocus
          editable={!composeMutation.isPending}
        />

        {image?.uri ? (
          <View style={styles.previewWrap}>
            <Image source={{ uri: image.uri }} style={styles.preview} />
            <Pressable
              style={styles.clearImage}
              onPress={() => setImage(null)}
              accessibilityLabel="画像を削除"
            >
              <Text style={styles.clearImageText}>画像を外す</Text>
            </Pressable>
          </View>
        ) : null}

        {pickerHint ? <Text style={styles.hint}>{pickerHint}</Text> : null}

        <View style={styles.actions}>
          <Pressable
            style={styles.secondary}
            onPress={() => void onPickImage()}
            disabled={composeMutation.isPending}
          >
            <Text style={styles.secondaryText}>画像を追加</Text>
          </Pressable>
          <Pressable
            style={[styles.primary, !canSubmit && styles.disabled]}
            disabled={!canSubmit}
            onPress={() => composeMutation.mutate()}
          >
            {composeMutation.isPending ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.primaryText}>投稿</Text>
            )}
          </Pressable>
        </View>

        {composeMutation.isError ? (
          <Text style={styles.error}>
            {composeMutation.error instanceof Error
              ? composeMutation.error.message
              : '投稿に失敗しました'}
          </Text>
        ) : null}
      </View>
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
  body: { flex: 1, padding: spacing.lg, gap: spacing.md },
  quoteBox: {
    backgroundColor: brand.surface,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: brand.border,
    padding: spacing.md,
    gap: spacing.xs,
  },
  quoteLabel: { ...typography.meta, color: brand.muted, fontWeight: '700' },
  quoteBody: { ...typography.body, color: brand.ink },
  input: {
    minHeight: 140,
    backgroundColor: brand.surface,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: brand.border,
    padding: spacing.md,
    ...typography.body,
    color: brand.ink,
    textAlignVertical: 'top',
  },
  previewWrap: { gap: spacing.sm },
  preview: {
    width: '100%',
    height: 200,
    borderRadius: radii.md,
    backgroundColor: brand.wineSoft,
  },
  clearImage: { alignSelf: 'flex-start' },
  clearImageText: { ...typography.meta, color: brand.danger },
  actions: { flexDirection: 'row', gap: spacing.sm, justifyContent: 'flex-end' },
  primary: {
    backgroundColor: brand.wine,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm + 2,
    borderRadius: radii.md,
    minWidth: 88,
    alignItems: 'center',
  },
  primaryText: { color: '#fff', fontWeight: '700' },
  secondary: {
    backgroundColor: brand.wineSoft,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderRadius: radii.md,
  },
  secondaryText: { ...typography.meta, color: brand.wine, fontWeight: '700' },
  disabled: { opacity: 0.4 },
  hint: { ...typography.meta, color: brand.muted, textAlign: 'center' },
  error: { ...typography.meta, color: brand.danger },
});
