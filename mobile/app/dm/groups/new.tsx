import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { brand, radii, spacing, typography } from '@/constants/theme';
import { createGroup, fetchGroupCandidates } from '@/src/api/dm';
import type { DmAuthor } from '@/src/api/dmTypes';
import { queryKeys } from '@/src/api/queryKeys';
import { useAuth } from '@/src/auth/AuthProvider';

export default function GroupCreateScreen() {
  const { me, status } = useAuth();
  const userId = me?.user?.id ?? null;
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [formError, setFormError] = useState<string | null>(null);

  const candidatesQuery = useQuery({
    queryKey: queryKeys.dmGroupCandidates(userId, query.trim()),
    enabled: status === 'authenticated',
    queryFn: ({ signal }) => fetchGroupCandidates(query.trim(), { signal }),
    staleTime: 20_000,
  });

  const candidates = useMemo(() => {
    const raw =
      candidatesQuery.data?.candidates ??
      candidatesQuery.data?.following ??
      [];
    return raw.filter((c): c is DmAuthor & { id: number } => c.id != null);
  }, [candidatesQuery.data]);

  const createMutation = useMutation({
    mutationFn: () => createGroup([...selected], name.trim() || undefined),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.dmInbox(userId, 'all'),
      });
      router.replace(`/dm/groups/${result.room_id}` as never);
    },
    onError: (err) => {
      setFormError(
        err instanceof Error ? err.message : 'グループの作成に失敗しました'
      );
    },
  });

  const toggle = (id: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  if (status !== 'authenticated') {
    return (
      <SafeAreaView style={styles.safe} edges={['bottom']}>
        <Stack.Screen options={{ title: 'グループ作成' }} />
        <View style={styles.center}>
          <Text style={styles.emptyTitle}>ログインが必要です</Text>
          <Text style={styles.hint}>グループを作成するにはログインしてください</Text>
          <Pressable style={styles.primaryBtn} onPress={() => router.push('/login')}>
            <Text style={styles.primaryBtnText}>ログイン</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <Stack.Screen options={{ title: 'グループ作成' }} />
      <View style={styles.intro}>
        <Text style={styles.hint}>
          招待するメンバーを選びます。招待された相手は参加するまでメンバーになりません。
        </Text>
      </View>

      <View style={styles.fields}>
        <TextInput
          style={styles.input}
          value={name}
          onChangeText={setName}
          placeholder="グループ名（任意）"
          placeholderTextColor={brand.muted}
          maxLength={120}
        />
        <TextInput
          style={styles.input}
          value={query}
          onChangeText={setQuery}
          placeholder="ユーザーを検索"
          placeholderTextColor={brand.muted}
          autoCapitalize="none"
          autoCorrect={false}
        />
      </View>

      {candidatesQuery.isPending && candidates.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator color={brand.wine} />
          <Text style={styles.hint}>候補を読み込み中…</Text>
        </View>
      ) : candidatesQuery.isError && candidates.length === 0 ? (
        <View style={styles.center}>
          <Text style={styles.error}>候補を読み込めませんでした</Text>
          <Pressable
            style={styles.primaryBtn}
            onPress={() => void candidatesQuery.refetch()}
          >
            <Text style={styles.primaryBtnText}>再試行</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={candidates}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <View style={styles.centerPad}>
              <Text style={styles.emptyTitle}>
                {query.trim()
                  ? '該当するユーザーがいません'
                  : 'フォロー中のユーザーがいません'}
              </Text>
              <Text style={styles.hint}>検索して招待できます</Text>
            </View>
          }
          renderItem={({ item }) => {
            const checked = selected.has(item.id);
            return (
              <Pressable
                style={styles.row}
                onPress={() => toggle(item.id)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked }}
              >
                <View style={[styles.check, checked && styles.checkOn]}>
                  {checked ? <Text style={styles.checkMark}>✓</Text> : null}
                </View>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>
                    {item.initial || item.display_name.slice(0, 1)}
                  </Text>
                </View>
                <View style={styles.rowBody}>
                  <Text style={styles.name}>{item.display_name}</Text>
                  <Text style={styles.handle}>@{item.username}</Text>
                </View>
              </Pressable>
            );
          }}
        />
      )}

      {formError ? <Text style={styles.formError}>{formError}</Text> : null}

      <View style={styles.footer}>
        <Text style={styles.selectedCount}>
          {selected.size > 0
            ? `${selected.size}人を選択中`
            : '1人以上選択してください'}
        </Text>
        <Pressable
          style={[
            styles.primaryBtn,
            (selected.size === 0 || createMutation.isPending) &&
              styles.primaryDisabled,
          ]}
          disabled={selected.size === 0 || createMutation.isPending}
          onPress={() => {
            setFormError(null);
            createMutation.mutate();
          }}
        >
          <Text style={styles.primaryBtnText}>
            {createMutation.isPending ? '作成中…' : 'グループを作成'}
          </Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: brand.canvas },
  intro: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: brand.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: brand.border,
  },
  fields: {
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: brand.surface,
  },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: brand.border,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    backgroundColor: brand.canvas,
    color: brand.ink,
    ...typography.body,
  },
  list: { paddingBottom: spacing.xxl, flexGrow: 1 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: brand.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: brand.border,
  },
  check: {
    width: 22,
    height: 22,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: brand.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkOn: {
    backgroundColor: brand.wine,
    borderColor: brand.wine,
  },
  checkMark: { color: '#fff', fontWeight: '700', fontSize: 12 },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: radii.pill,
    backgroundColor: brand.wine,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#fff', fontWeight: '700' },
  rowBody: { flex: 1, gap: 2 },
  name: { ...typography.section, color: brand.ink, fontSize: 15 },
  handle: { ...typography.meta, color: brand.muted },
  footer: {
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: brand.border,
    backgroundColor: brand.surface,
  },
  selectedCount: { ...typography.meta, color: brand.muted },
  primaryBtn: {
    backgroundColor: brand.wine,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm + 2,
    borderRadius: radii.sm,
    alignItems: 'center',
  },
  primaryDisabled: { opacity: 0.4 },
  primaryBtnText: { color: '#fff', fontWeight: '700' },
  formError: {
    ...typography.meta,
    color: brand.danger,
    textAlign: 'center',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    padding: spacing.xl,
  },
  centerPad: {
    paddingTop: spacing.xxl * 2,
    paddingHorizontal: spacing.xl,
    alignItems: 'center',
    gap: spacing.sm,
  },
  emptyTitle: { ...typography.section, color: brand.ink, textAlign: 'center' },
  hint: { ...typography.meta, color: brand.muted, textAlign: 'center' },
  error: { ...typography.section, color: brand.danger, textAlign: 'center' },
});
