import { useQuery } from '@tanstack/react-query';
import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useCallback, useDeferredValue, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { brand, radii, spacing, typography } from '@/constants/theme';
import {
  fetchCoursesDiscover,
  fetchCoursesSearch,
} from '@/src/api/courses';
import { queryKeys } from '@/src/api/queryKeys';
import { useAuth } from '@/src/auth/AuthProvider';
import type { CourseOfferingCard } from '@/src/mocks/studentLife';

type ListRow =
  | { type: 'section'; id: string; title: string }
  | { type: 'course'; id: string; offering: CourseOfferingCard };

export default function CoursesScreen() {
  const { me, status } = useAuth();
  const userId = me?.user?.id ?? null;
  const [draft, setDraft] = useState('');
  const deferredQ = useDeferredValue(draft.trim());
  const searching = deferredQ.length > 0;

  const discoverQuery = useQuery({
    queryKey: queryKeys.coursesDiscover(userId),
    enabled: status !== 'bootstrapping' && !searching,
    queryFn: ({ signal }) => fetchCoursesDiscover({ signal }),
    staleTime: 30_000,
  });

  const searchQuery = useQuery({
    queryKey: queryKeys.coursesSearch(userId, deferredQ),
    enabled: status !== 'bootstrapping' && searching,
    queryFn: ({ signal }) =>
      fetchCoursesSearch({ q: deferredQ }, { signal }),
    staleTime: 20_000,
  });

  const rows: ListRow[] = useMemo(() => {
    if (searching) {
      return (searchQuery.data?.results ?? []).map((offering) => ({
        type: 'course' as const,
        id: `search-${offering.id}`,
        offering,
      }));
    }
    const data = discoverQuery.data;
    if (!data) return [];
    const out: ListRow[] = [];
    const pushSection = (
      key: string,
      title: string,
      items: CourseOfferingCard[]
    ) => {
      if (!items.length) return;
      out.push({ type: 'section', id: `sec-${key}`, title });
      for (const offering of items) {
        out.push({
          type: 'course',
          id: `${key}-${offering.id}`,
          offering,
        });
      }
    };
    pushSection('enrolled', '履修中', data.enrolled);
    pushSection('active', 'トークが活発', data.active);
    pushSection('popular', '人気の授業', data.popular);
    return out;
  }, [discoverQuery.data, searchQuery.data, searching]);

  const isPending = searching
    ? searchQuery.isPending
    : discoverQuery.isPending && !discoverQuery.data;
  const isError = searching ? searchQuery.isError : discoverQuery.isError;
  const refetch = searching ? searchQuery.refetch : discoverQuery.refetch;

  const renderItem = useCallback(({ item }: { item: ListRow }) => {
    if (item.type === 'section') {
      return <Text style={styles.section}>{item.title}</Text>;
    }
    const o = item.offering;
    return (
      <Pressable
        style={styles.row}
        onPress={() => router.push(`/courses/${o.id}`)}
        accessibilityRole="button"
      >
        <Text style={styles.rowTitle}>{o.title}</Text>
        <Text style={styles.rowMeta}>
          {o.instructor} · {o.schedule_label}
          {o.review_overall != null
            ? ` · ★${o.review_overall}`
            : ''}
        </Text>
        <Text style={styles.rowFoot}>
          履修 {o.enrollment_count}
          {o.room ? ` · ${o.room}` : ''}
        </Text>
      </Pressable>
    );
  }, []);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>授業</Text>
        <Text style={styles.lead}>ディスカバーと検索から授業詳細へ</Text>
        <TextInput
          style={styles.input}
          value={draft}
          onChangeText={setDraft}
          placeholder="授業名・教員名で検索"
          placeholderTextColor={brand.muted}
          returnKeyType="search"
          autoCorrect={false}
          autoCapitalize="none"
          clearButtonMode="while-editing"
        />
      </View>

      {isPending ? (
        <View style={styles.center}>
          <ActivityIndicator color={brand.wine} />
        </View>
      ) : isError ? (
        <View style={styles.center}>
          <Text style={styles.error}>読み込みに失敗しました</Text>
          <Pressable style={styles.retry} onPress={() => void refetch()}>
            <Text style={styles.retryText}>再試行</Text>
          </Pressable>
        </View>
      ) : (
        <FlashList
          data={rows}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <Text style={styles.empty}>
              {searching
                ? '一致する授業がありません'
                : '表示できる授業がありません'}
            </Text>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: brand.canvas },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    gap: spacing.sm,
    backgroundColor: brand.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: brand.border,
  },
  title: { ...typography.title, color: brand.ink },
  lead: { ...typography.meta, color: brand.muted },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: brand.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    ...typography.body,
    color: brand.ink,
    backgroundColor: brand.canvas,
  },
  list: { paddingBottom: spacing.xxl },
  section: {
    ...typography.section,
    color: brand.ink,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.sm,
  },
  row: {
    backgroundColor: brand.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: brand.border,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: 4,
  },
  rowTitle: { ...typography.body, color: brand.ink, fontWeight: '700' },
  rowMeta: { ...typography.meta, color: brand.muted },
  rowFoot: { ...typography.meta, color: brand.wine },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  empty: {
    ...typography.body,
    color: brand.muted,
    textAlign: 'center',
    padding: spacing.xl,
  },
  error: { ...typography.section, color: brand.danger },
  retry: {
    backgroundColor: brand.wine,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radii.sm,
  },
  retryText: { color: '#fff', fontWeight: '700' },
});
