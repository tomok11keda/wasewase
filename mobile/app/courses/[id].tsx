import { useQuery } from '@tanstack/react-query';
import { FlashList } from '@shopify/flash-list';
import { useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { brand, radii, spacing, typography } from '@/constants/theme';
import {
  fetchCourseOfferingDetail,
  fetchCourseReviews,
} from '@/src/api/courses';
import { queryKeys } from '@/src/api/queryKeys';
import { useAuth } from '@/src/auth/AuthProvider';
import type { CourseReview } from '@/src/mocks/studentLife';

export default function CourseDetailScreen() {
  const rawId = useLocalSearchParams<{ id: string }>().id;
  const offeringId = Number(rawId);
  const { me, status } = useAuth();
  const userId = me?.user?.id ?? null;

  const detailQuery = useQuery({
    queryKey: queryKeys.courseOffering(offeringId, userId),
    enabled:
      Number.isFinite(offeringId) &&
      offeringId > 0 &&
      status !== 'bootstrapping',
    queryFn: ({ signal }) => fetchCourseOfferingDetail(offeringId, { signal }),
    staleTime: 30_000,
  });

  const reviewsQuery = useQuery({
    queryKey: queryKeys.courseReviews(offeringId, userId),
    enabled:
      Number.isFinite(offeringId) &&
      offeringId > 0 &&
      status !== 'bootstrapping',
    queryFn: ({ signal }) => fetchCourseReviews(offeringId, { signal }),
    staleTime: 30_000,
  });

  const offering = detailQuery.data?.offering;
  const summary = detailQuery.data?.review_summary ?? reviewsQuery.data?.summary;
  const reviews = useMemo(
    () => reviewsQuery.data?.reviews ?? [],
    [reviewsQuery.data]
  );

  if (!Number.isFinite(offeringId) || offeringId <= 0) {
    return (
      <SafeAreaView style={styles.safe}>
        <Text style={styles.error}>授業IDが不正です</Text>
      </SafeAreaView>
    );
  }

  const loading =
    (detailQuery.isPending && !offering) ||
    (reviewsQuery.isPending && !reviewsQuery.data);

  if (loading) {
    return (
      <SafeAreaView style={styles.safe} edges={['bottom']}>
        <View style={styles.center}>
          <ActivityIndicator color={brand.wine} />
        </View>
      </SafeAreaView>
    );
  }

  if (detailQuery.isError && !offering) {
    return (
      <SafeAreaView style={styles.safe} edges={['bottom']}>
        <View style={styles.center}>
          <Text style={styles.error}>授業を読み込めませんでした</Text>
          <Pressable
            style={styles.retry}
            onPress={() => {
              void detailQuery.refetch();
              void reviewsQuery.refetch();
            }}
          >
            <Text style={styles.retryText}>再試行</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <FlashList
        data={reviews}
        keyExtractor={(item: CourseReview) => String(item.id)}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          offering ? (
            <View style={styles.header}>
              <Text style={styles.title}>{offering.title}</Text>
              <Text style={styles.meta}>
                {offering.instructor} · {offering.schedule_label}
              </Text>
              <Text style={styles.meta}>
                {offering.semester_label} {offering.academic_year}
                {offering.room ? ` · ${offering.room}` : ''}
                {offering.credits ? ` · ${offering.credits}単位` : ''}
              </Text>
              <View style={styles.stats}>
                <Stat
                  label="履修"
                  value={String(offering.enrollment_count)}
                />
                <Stat
                  label="口コミ"
                  value={String(summary?.count ?? 0)}
                />
                <Stat
                  label="総合"
                  value={
                    summary?.overall != null ? `★${summary.overall}` : '—'
                  }
                />
              </View>
              <Text style={styles.section}>口コミ</Text>
            </View>
          ) : null
        }
        renderItem={({ item }) => (
          <View style={styles.review}>
            <Text style={styles.reviewRating}>★{item.overall_rating}</Text>
            <Text style={styles.reviewBody}>
              {item.comment || '（コメントなし）'}
            </Text>
            <Text style={styles.reviewMeta}>
              難易度 {item.difficulty_rating} · 課題 {item.workload_rating}
              {item.is_own ? ' · 自分の口コミ' : ''}
            </Text>
          </View>
        )}
        ListEmptyComponent={
          <Text style={styles.empty}>まだ口コミはありません</Text>
        }
      />
    </SafeAreaView>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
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
  list: { paddingBottom: spacing.xxl },
  header: {
    padding: spacing.lg,
    gap: spacing.sm,
    backgroundColor: brand.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: brand.border,
  },
  title: { ...typography.title, color: brand.ink },
  meta: { ...typography.meta, color: brand.muted },
  stats: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginTop: spacing.md,
    backgroundColor: brand.canvas,
    borderRadius: radii.md,
    paddingVertical: spacing.md,
  },
  stat: { alignItems: 'center' },
  statValue: { ...typography.section, color: brand.ink },
  statLabel: { ...typography.meta, color: brand.muted },
  section: {
    ...typography.section,
    color: brand.ink,
    marginTop: spacing.lg,
  },
  review: {
    backgroundColor: brand.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: brand.border,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: 4,
  },
  reviewRating: { ...typography.meta, color: brand.wine, fontWeight: '700' },
  reviewBody: { ...typography.body, color: brand.ink },
  reviewMeta: { ...typography.meta, color: brand.muted },
  empty: {
    ...typography.meta,
    color: brand.muted,
    textAlign: 'center',
    paddingVertical: spacing.xl,
  },
  error: { ...typography.section, color: brand.danger, textAlign: 'center' },
  retry: {
    backgroundColor: brand.wine,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radii.sm,
  },
  retryText: { color: '#fff', fontWeight: '700' },
});
