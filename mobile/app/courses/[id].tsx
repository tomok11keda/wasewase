import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FlashList } from '@shopify/flash-list';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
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
import { ApiClientError } from '@/src/api/client';
import {
  enrollCourseOffering,
  fetchCourseOfferingDetail,
  fetchCourseReviews,
  openCourseTalk,
  postCourseReview,
  unenrollCourseOffering,
} from '@/src/api/courses';
import { queryKeys } from '@/src/api/queryKeys';
import { useAuth } from '@/src/auth/AuthProvider';
import type { CourseReview } from '@/src/mocks/studentLife';

const RATING_KEYS = [
  { key: 'overall_rating', label: '総合' },
  { key: 'difficulty_rating', label: '難易度' },
  { key: 'workload_rating', label: '課題量' },
  { key: 'attendance_rating', label: '出席' },
  { key: 'exam_rating', label: '試験' },
] as const;

type RatingKey = (typeof RATING_KEYS)[number]['key'];

const DEFAULT_RATINGS: Record<RatingKey, number> = {
  overall_rating: 3,
  difficulty_rating: 3,
  workload_rating: 3,
  attendance_rating: 3,
  exam_rating: 3,
};

export default function CourseDetailScreen() {
  const rawId = useLocalSearchParams<{ id: string }>().id;
  const offeringId = Number(rawId);
  const { me, status } = useAuth();
  const userId = me?.user?.id ?? null;
  const queryClient = useQueryClient();
  const [ratings, setRatings] = useState(DEFAULT_RATINGS);
  const [comment, setComment] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [showReviewForm, setShowReviewForm] = useState(false);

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

  const enrolled = offering?.viewer_enrollment === 'current';
  const canReview = Boolean(detailQuery.data?.can_review) || enrolled;

  const invalidateCourse = () => {
    void queryClient.invalidateQueries({
      queryKey: queryKeys.courseOffering(offeringId, userId),
    });
    void queryClient.invalidateQueries({
      queryKey: queryKeys.courseReviews(offeringId, userId),
    });
    void queryClient.invalidateQueries({
      queryKey: queryKeys.coursesDiscover(userId),
    });
    void queryClient.invalidateQueries({
      queryKey: queryKeys.timetableSlots(userId),
    });
  };

  const enrollMutation = useMutation({
    mutationFn: () =>
      enrollCourseOffering(offeringId, {
        slot_key: offering?.slot_key,
        add_meeting: true,
      }),
    onSuccess: () => {
      setActionError(null);
      invalidateCourse();
    },
    onError: () => setActionError('履修登録に失敗しました'),
  });

  const unenrollMutation = useMutation({
    mutationFn: () => unenrollCourseOffering(offeringId),
    onSuccess: () => {
      setActionError(null);
      setShowReviewForm(false);
      invalidateCourse();
    },
    onError: () => setActionError('履修解除に失敗しました'),
  });

  const talkMutation = useMutation({
    mutationFn: () => openCourseTalk(offeringId),
    onSuccess: (data) => {
      setActionError(null);
      queryClient.setQueryData(queryKeys.courseTalk(data.room.id, userId), {
        room: data.room,
        offeringTitle: data.offering?.title || data.room.name,
        messages: data.messages || [],
        has_more: Boolean(data.has_more),
        next_before:
          data.next_before != null ? Number(data.next_before) : null,
        can_send: data.room.can_send !== false,
      });
      router.push(`/courses/talk/${data.room.id}`);
    },
    onError: (err: Error) => {
      const code = err instanceof ApiClientError ? err.code : '';
      setActionError(
        code === 'not_found'
          ? 'この授業のトークは利用できません'
          : code === 'forbidden' || code === 'authentication_required'
            ? '授業トークを開くにはログインが必要です'
            : '授業トークを開けませんでした。通信環境を確認して再試行してください。'
      );
    },
  });

  const hasOwnReview = reviews.some((r) => r.is_own);
  const reviewCount = summary?.count ?? reviews.length;

  const reviewMutation = useMutation({
    mutationFn: () =>
      postCourseReview(offeringId, {
        ...ratings,
        comment: comment.trim() || undefined,
      }),
    onSuccess: () => {
      setActionError(null);
      setShowReviewForm(false);
      setComment('');
      invalidateCourse();
    },
    onError: () => setActionError('口コミの投稿に失敗しました'),
  });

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

  const busy =
    enrollMutation.isPending ||
    unenrollMutation.isPending ||
    talkMutation.isPending ||
    reviewMutation.isPending;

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

              {enrolled ? (
                <Text style={styles.enrolledBadge}>履修中</Text>
              ) : null}

              <View style={styles.actions}>
                {enrolled ? (
                  <Pressable
                    style={[styles.btn, styles.btnOutline]}
                    disabled={busy}
                    onPress={() => unenrollMutation.mutate()}
                  >
                    <Text style={styles.btnOutlineText}>履修を解除</Text>
                  </Pressable>
                ) : (
                  <Pressable
                    style={[styles.btn, styles.btnPrimary]}
                    disabled={busy || status !== 'authenticated'}
                    onPress={() => enrollMutation.mutate()}
                  >
                    <Text style={styles.btnPrimaryText}>履修する</Text>
                  </Pressable>
                )}
                <Pressable
                  style={[styles.btn, styles.btnPrimary]}
                  disabled={busy || status !== 'authenticated'}
                  onPress={() => talkMutation.mutate()}
                >
                  <Text style={styles.btnPrimaryText}>授業トーク</Text>
                </Pressable>
              </View>

              {canReview && !hasOwnReview ? (
                <Pressable
                  style={styles.reviewCta}
                  onPress={() => setShowReviewForm(true)}
                  accessibilityRole="button"
                >
                  <Text style={styles.reviewCtaTitle}>口コミを書く</Text>
                  <Text style={styles.reviewCtaLead}>
                    {reviewCount === 0
                      ? '最初の口コミを投稿して、後輩の履修判断を助けましょう'
                      : 'あなたの履修体験を共有してください（特典の捏造はありません）'}
                  </Text>
                </Pressable>
              ) : null}

              {canReview ? (
                <Pressable
                  style={styles.reviewToggle}
                  onPress={() => setShowReviewForm((v) => !v)}
                >
                  <Text style={styles.reviewToggleText}>
                    {showReviewForm
                      ? '口コミフォームを閉じる'
                      : hasOwnReview
                        ? '口コミを編集・再投稿'
                        : '口コミフォームを開く'}
                  </Text>
                </Pressable>
              ) : (
                <Text style={styles.hint}>
                  口コミは履修登録後に投稿できます
                </Text>
              )}

              {showReviewForm && canReview ? (
                <View style={styles.reviewForm}>
                  {RATING_KEYS.map(({ key, label }) => (
                    <View key={key} style={styles.ratingRow}>
                      <Text style={styles.ratingLabel}>{label}</Text>
                      <View style={styles.stars}>
                        {[1, 2, 3, 4, 5].map((n) => {
                          const active = ratings[key] >= n;
                          return (
                            <Pressable
                              key={n}
                              onPress={() =>
                                setRatings((prev) => ({ ...prev, [key]: n }))
                              }
                              hitSlop={6}
                              style={[
                                styles.starBtn,
                                active && styles.starBtnActive,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.starText,
                                  active && styles.starTextActive,
                                ]}
                              >
                                {n}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  ))}
                  <TextInput
                    style={styles.commentInput}
                    value={comment}
                    onChangeText={setComment}
                    placeholder="コメント（任意）"
                    placeholderTextColor={brand.muted}
                    multiline
                    maxLength={1000}
                  />
                  <Pressable
                    style={[styles.btn, styles.btnPrimary]}
                    disabled={busy}
                    onPress={() => reviewMutation.mutate()}
                  >
                    <Text style={styles.btnPrimaryText}>口コミを投稿</Text>
                  </Pressable>
                </View>
              ) : null}

              {actionError ? (
                <Text style={styles.actionError}>{actionError}</Text>
              ) : null}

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
          <View style={styles.emptyBlock}>
            <Text style={styles.empty}>まだ口コミはありません</Text>
            {canReview && !hasOwnReview ? (
              <Pressable
                style={[styles.btn, styles.btnPrimary]}
                onPress={() => setShowReviewForm(true)}
              >
                <Text style={styles.btnPrimaryText}>最初の口コミを書く</Text>
              </Pressable>
            ) : null}
          </View>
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
  enrolledBadge: {
    ...typography.meta,
    color: brand.wine,
    fontWeight: '700',
    marginTop: spacing.xs,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  btn: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderRadius: radii.sm,
  },
  btnPrimary: { backgroundColor: brand.wine },
  btnPrimaryText: { color: '#fff', fontWeight: '700' },
  btnOutline: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: brand.border,
    backgroundColor: brand.canvas,
  },
  btnOutlineText: { color: brand.ink, fontWeight: '700' },
  reviewCta: {
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: brand.wineSoft,
    gap: 4,
  },
  reviewCtaTitle: {
    ...typography.section,
    color: brand.wine,
    fontWeight: '700',
  },
  reviewCtaLead: { ...typography.meta, color: brand.ink },
  reviewToggle: { marginTop: spacing.sm, paddingVertical: spacing.xs },
  reviewToggleText: { ...typography.meta, color: brand.wine, fontWeight: '700' },
  hint: { ...typography.meta, color: brand.muted, marginTop: spacing.xs },
  emptyBlock: {
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.xl,
  },
  reviewForm: {
    marginTop: spacing.sm,
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: brand.canvas,
    borderRadius: radii.md,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  ratingLabel: { ...typography.meta, color: brand.ink, width: 56 },
  stars: { flexDirection: 'row', gap: 6, flex: 1, justifyContent: 'flex-end' },
  starBtn: {
    width: 32,
    height: 32,
    borderRadius: radii.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: brand.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: brand.surface,
  },
  starBtnActive: {
    backgroundColor: brand.wine,
    borderColor: brand.wine,
  },
  starText: { ...typography.meta, color: brand.muted, fontWeight: '700' },
  starTextActive: { color: '#fff' },
  commentInput: {
    minHeight: 72,
    maxHeight: 140,
    borderRadius: radii.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: brand.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: brand.surface,
    color: brand.ink,
    ...typography.body,
    textAlignVertical: 'top',
  },
  actionError: { ...typography.meta, color: brand.danger, marginTop: spacing.xs },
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
