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

import { brand, radii, spacing, typography } from '@/constants/theme';
import { ApiClientError } from '@/src/api/client';
import { openCourseTalk } from '@/src/api/courses';
import { queryKeys } from '@/src/api/queryKeys';
import { useAuth } from '@/src/auth/AuthProvider';
import { routeParamId } from '@/src/ui/routeParams';
import { StackScreen } from '@/src/ui/StackScreen';

export default function CourseTalkByOfferingScreen() {
  const offeringId = routeParamId(useLocalSearchParams<{ id: string }>().id);
  const { status, me } = useAuth();
  const userId = me?.user?.id ?? null;
  const queryClient = useQueryClient();
  const started = useRef(false);

  const openMutation = useMutation({
    mutationFn: () => openCourseTalk(offeringId),
    onSuccess: (data) => {
      const roomId = data?.room?.id;
      if (!roomId) {
        throw new ApiClientError({
          status: 500,
          code: 'invalid_payload',
          message: '授業トークのルーム情報が不正です',
        });
      }
      queryClient.setQueryData(queryKeys.courseTalk(roomId, userId), {
        room: data.room,
        offeringTitle: data.offering?.title || data.room.name,
        messages: data.messages || [],
        has_more: Boolean(data.has_more),
        next_before:
          data.next_before != null ? Number(data.next_before) : null,
        can_send: data.room.can_send !== false,
      });
      router.replace({
        pathname: '/courses/talk/[roomId]',
        params: { roomId: String(roomId) },
      });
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

  const invalidId = !Number.isFinite(offeringId) || offeringId <= 0;
  const err = invalidId
    ? '授業IDが不正です'
    : openMutation.error instanceof ApiClientError
      ? openMutation.error.message || openMutation.error.code
      : openMutation.isError
        ? '授業トークを開けませんでした'
        : null;

  return (
    <StackScreen>
      <Stack.Screen options={{ title: '授業トーク' }} />
      <View style={styles.center}>
        {err ? (
          <>
            <Text style={styles.error}>{err}</Text>
            {!invalidId ? (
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
            ) : null}
            <Pressable
              style={styles.back}
              onPress={() => {
                if (invalidId) {
                  router.back();
                  return;
                }
                router.replace({
                  pathname: '/courses/[id]',
                  params: { id: String(offeringId) },
                });
              }}
            >
              <Text style={styles.backText}>
                {invalidId ? '戻る' : '授業詳細へ戻る'}
              </Text>
            </Pressable>
          </>
        ) : (
          <>
            <ActivityIndicator color={brand.wine} />
            <Text style={styles.hint}>授業トークを開いています…</Text>
          </>
        )}
      </View>
    </StackScreen>
  );
}

const styles = StyleSheet.create({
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
