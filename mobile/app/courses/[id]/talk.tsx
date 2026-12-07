/**
 * Offering-scoped talk entry (Capacitor spa_path parity: /courses/:id/talk).
 * Opens (or joins) the course talk room then replaces with room route.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { brand, radii, spacing, typography } from '@/constants/theme';
import { ApiClientError } from '@/src/api/client';
import { openCourseTalk } from '@/src/api/courses';
import { queryKeys } from '@/src/api/queryKeys';
import { useAuth } from '@/src/auth/AuthProvider';

export default function CourseTalkByOfferingScreen() {
  const rawId = useLocalSearchParams<{ id: string }>().id;
  const offeringId = Number(rawId);
  const { status, me } = useAuth();
  const userId = me?.user?.id ?? null;
  const queryClient = useQueryClient();
  const started = useRef(false);

  const openMutation = useMutation({
    mutationFn: () => openCourseTalk(offeringId),
    onSuccess: (data) => {
      queryClient.setQueryData(queryKeys.courseTalk(data.room.id, userId), {
        room: data.room,
        offeringTitle: data.offering?.title || data.room.name,
        messages: data.messages || [],
        has_more: Boolean(data.has_more),
        next_before:
          data.next_before != null ? Number(data.next_before) : null,
        can_send: data.room.can_send !== false,
      });
      router.replace(`/courses/talk/${data.room.id}`);
    },
  });

  useEffect(() => {
    if (started.current) return;
    if (status === 'bootstrapping') return;
    if (status !== 'authenticated') {
      router.replace('/login');
      return;
    }
    if (!Number.isFinite(offeringId) || offeringId <= 0) return;
    started.current = true;
    openMutation.mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, offeringId]);

  const err =
    openMutation.error instanceof ApiClientError
      ? openMutation.error.message || openMutation.error.code
      : openMutation.isError
        ? '授業トークを開けませんでした'
        : null;

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <Stack.Screen options={{ title: '授業トーク' }} />
      <View style={styles.center}>
        {err ? (
          <>
            <Text style={styles.error}>{err}</Text>
            <Pressable
              style={styles.retry}
              onPress={() => {
                started.current = false;
                openMutation.reset();
                started.current = true;
                openMutation.mutate();
              }}
            >
              <Text style={styles.retryText}>再試行</Text>
            </Pressable>
            <Pressable
              style={styles.back}
              onPress={() => router.replace(`/courses/${offeringId}`)}
            >
              <Text style={styles.backText}>授業詳細へ戻る</Text>
            </Pressable>
          </>
        ) : (
          <>
            <ActivityIndicator color={brand.wine} />
            <Text style={styles.hint}>授業トークを開いています…</Text>
          </>
        )}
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
    gap: spacing.sm,
    padding: spacing.xl,
  },
  hint: { ...typography.meta, color: brand.muted },
  error: { ...typography.section, color: brand.danger, textAlign: 'center' },
  retry: {
    backgroundColor: brand.wine,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radii.sm,
  },
  retryText: { color: '#fff', fontWeight: '700' },
  back: { padding: spacing.sm },
  backText: { ...typography.meta, color: brand.wine, fontWeight: '700' },
});
