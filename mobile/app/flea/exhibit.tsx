import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { useCallback, useState } from 'react';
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
import { createListing, fetchExhibitMeta } from '@/src/api/flea';
import { queryKeys } from '@/src/api/queryKeys';
import { useAuth } from '@/src/auth/AuthProvider';

async function pickImageSafe(): Promise<ComposeImageAsset | null> {
  try {
    const ImagePicker = await import('expo-image-picker');
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) return null;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.85,
      allowsEditing: true,
    });
    if (result.canceled || !result.assets?.[0]?.uri) return null;
    const asset = result.assets[0];
    return {
      uri: asset.uri,
      name: asset.fileName ?? 'product.jpg',
      type: asset.mimeType ?? 'image/jpeg',
    };
  } catch {
    return null;
  }
}

export default function FleaExhibitScreen() {
  const { status } = useAuth();
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [campus, setCampus] = useState('');
  const [faculty, setFaculty] = useState('');
  const [description, setDescription] = useState('');
  const [courseName, setCourseName] = useState('');
  const [professorName, setProfessorName] = useState('');
  const [image, setImage] = useState<ComposeImageAsset | null>(null);
  const [pickerHint, setPickerHint] = useState<string | null>(null);

  const metaQuery = useQuery({
    queryKey: queryKeys.fleaExhibitMeta(),
    enabled: status !== 'bootstrapping',
    queryFn: ({ signal }) => fetchExhibitMeta({ signal }),
    staleTime: 60_000,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      createListing({
        name: name.trim(),
        price: Number(price) || 0,
        handover_campus: campus,
        description,
        course_name: courseName,
        professor_name: professorName,
        faculty,
        image,
      }),
    onSuccess: async (data) => {
      await queryClient.invalidateQueries({ queryKey: ['flea-list'] });
      router.replace(`/flea/${data.product.id}`);
    },
  });

  const onPickImage = useCallback(async () => {
    setPickerHint(null);
    const picked = await pickImageSafe();
    if (!picked) {
      setPickerHint('画像を選べませんでした');
      return;
    }
    setImage(picked);
  }, []);

  if (status !== 'authenticated') {
    return (
      <SafeAreaView style={styles.safe} edges={['bottom']}>
        <Stack.Screen options={{ title: '出品する' }} />
        <View style={styles.center}>
          <Text style={styles.hint}>出品するにはログインが必要です</Text>
          <Pressable style={styles.submit} onPress={() => router.push('/login')}>
            <Text style={styles.submitText}>ログイン</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const campuses = metaQuery.data?.campus_choices?.filter((c) => c.value) ?? [];
  const faculties = metaQuery.data?.faculty_choices?.filter((c) => c.value) ?? [];
  const canSubmit =
    Boolean(name.trim()) &&
    Boolean(campus) &&
    Boolean(image?.uri) &&
    Number(price) >= 0 &&
    !createMutation.isPending;

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <Stack.Screen options={{ title: '出品する' }} />
      <ScrollView
        contentContainerStyle={styles.form}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.label}>商品画像（必須）</Text>
        <Pressable style={styles.imagePick} onPress={() => void onPickImage()}>
          {image?.uri ? (
            <Image source={{ uri: image.uri }} style={styles.preview} />
          ) : (
            <Text style={styles.imagePickText}>写真を選ぶ</Text>
          )}
        </Pressable>
        {pickerHint ? <Text style={styles.error}>{pickerHint}</Text> : null}

        <Text style={styles.label}>商品名</Text>
        <TextInput
          style={styles.input}
          value={name}
          onChangeText={setName}
          placeholder="例：線形代数の教科書"
          placeholderTextColor={brand.muted}
        />

        <Text style={styles.label}>価格（円）</Text>
        <TextInput
          style={styles.input}
          value={price}
          onChangeText={setPrice}
          keyboardType="number-pad"
          placeholder="1000"
          placeholderTextColor={brand.muted}
        />

        <Text style={styles.label}>受け渡しキャンパス</Text>
        <View style={styles.chips}>
          {campuses.map((c) => (
            <Pressable
              key={c.value}
              style={[styles.chip, campus === c.value && styles.chipActive]}
              onPress={() => setCampus(c.value)}
            >
              <Text
                style={[
                  styles.chipText,
                  campus === c.value && styles.chipTextActive,
                ]}
              >
                {c.label}
              </Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.label}>学部（任意）</Text>
        <View style={styles.chips}>
          {faculties.map((f) => (
            <Pressable
              key={f.value}
              style={[styles.chip, faculty === f.value && styles.chipActive]}
              onPress={() =>
                setFaculty((prev) => (prev === f.value ? '' : f.value))
              }
            >
              <Text
                style={[
                  styles.chipText,
                  faculty === f.value && styles.chipTextActive,
                ]}
              >
                {f.label}
              </Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.label}>説明</Text>
        <TextInput
          style={[styles.input, styles.multiline]}
          value={description}
          onChangeText={setDescription}
          multiline
          placeholder="状態・受け渡し希望など"
          placeholderTextColor={brand.muted}
        />

        <Text style={styles.label}>授業名（任意）</Text>
        <TextInput
          style={styles.input}
          value={courseName}
          onChangeText={setCourseName}
          placeholder="例：線形代数Ⅰ"
          placeholderTextColor={brand.muted}
        />

        <Text style={styles.label}>教授名（任意）</Text>
        <TextInput
          style={styles.input}
          value={professorName}
          onChangeText={setProfessorName}
          placeholder="例：山田太郎"
          placeholderTextColor={brand.muted}
        />

        <Pressable
          style={[styles.submit, !canSubmit && styles.disabled]}
          disabled={!canSubmit}
          onPress={() => createMutation.mutate()}
        >
          {createMutation.isPending ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.submitText}>出品する</Text>
          )}
        </Pressable>
        {createMutation.isError ? (
          <Text style={styles.error}>
            {createMutation.error instanceof Error
              ? createMutation.error.message
              : '出品に失敗しました'}
          </Text>
        ) : null}
        <Text style={styles.note}>
          出品画像は必須です。現金手渡しの取引チャットと連動します。
        </Text>
      </ScrollView>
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
  form: { padding: spacing.lg, gap: spacing.sm, paddingBottom: spacing.xxl },
  label: { ...typography.meta, color: brand.muted, fontWeight: '700', marginTop: spacing.sm },
  input: {
    borderWidth: 1,
    borderColor: brand.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: brand.surface,
    color: brand.ink,
    ...typography.body,
  },
  multiline: { minHeight: 96, textAlignVertical: 'top' },
  imagePick: {
    height: 160,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: brand.border,
    backgroundColor: brand.surface,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  imagePickText: { ...typography.body, color: brand.wine, fontWeight: '700' },
  preview: { width: '100%', height: '100%' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  chip: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.sm,
    backgroundColor: brand.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: brand.border,
  },
  chipActive: { backgroundColor: brand.wineSoft, borderColor: brand.wine },
  chipText: { ...typography.meta, color: brand.muted },
  chipTextActive: { color: brand.wine, fontWeight: '700' },
  submit: {
    marginTop: spacing.lg,
    backgroundColor: brand.wine,
    borderRadius: radii.md,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  submitText: { color: '#fff', fontWeight: '700' },
  disabled: { opacity: 0.45 },
  error: { ...typography.meta, color: brand.danger, textAlign: 'center' },
  hint: { ...typography.body, color: brand.muted },
  note: { ...typography.meta, color: brand.muted, marginTop: spacing.sm },
});
