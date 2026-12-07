import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { brand, radii, spacing, typography } from '@/constants/theme';
import {
  deleteCourseTalkMessage,
  fetchCourseTalkMessages,
  fetchCourseTalkRoom,
  openCourseTalk,
  sendCourseTalkMessage,
} from '@/src/api/courses';
import { queryKeys } from '@/src/api/queryKeys';
import { useAuth } from '@/src/auth/AuthProvider';
import { routeParamId } from '@/src/ui/routeParams';
import { StackScreen, useStackKeyboardOffset } from '@/src/ui/StackScreen';
import type {
  CourseTalkMessage,
  CourseTalkRoom,
} from '@/src/mocks/studentLife';

function isTombstone(m: CourseTalkMessage): boolean {
  return Boolean(m.is_deleted || m.is_removed);
}

function tombstoneLabel(m: CourseTalkMessage): string {
  if (m.is_removed) return 'このメッセージは運営により削除されました';
  return 'このメッセージは削除されました';
}

type TalkCache = {
  room: CourseTalkRoom;
  offeringTitle: string;
  messages: CourseTalkMessage[];
  has_more: boolean;
  next_before: number | null;
  can_send: boolean;
};

function messageKey(m: CourseTalkMessage): string {
  if (m._tempKey) return m._tempKey;
  return String(m.id);
}

export default function CourseTalkScreen() {
  const roomId = routeParamId(useLocalSearchParams<{ roomId: string }>().roomId);
  const { me, status } = useAuth();
  const userId = me?.user?.id ?? null;
  const queryClient = useQueryClient();
  const listRef = useRef<FlatList<CourseTalkMessage>>(null);
  const [draft, setDraft] = useState('');
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [localExtras, setLocalExtras] = useState<CourseTalkMessage[]>([]);

  const keyboardOffset = useStackKeyboardOffset();

  const talkQuery = useQuery({
    queryKey: queryKeys.courseTalk(roomId, userId),
    enabled:
      Number.isFinite(roomId) &&
      roomId > 0 &&
      status === 'authenticated',
    queryFn: async ({ signal }): Promise<TalkCache> => {
      const existing = queryClient.getQueryData<TalkCache>(
        queryKeys.courseTalk(roomId, userId)
      );
      const offeringId = existing?.room?.offering_id;

      if (offeringId && offeringId > 0) {
        const opened = await openCourseTalk(offeringId, {
          signal,
          method: 'GET',
        });
        return {
          room: opened.room,
          offeringTitle: opened.offering?.title || opened.room.name,
          messages: opened.messages || [],
          has_more: Boolean(opened.has_more),
          next_before:
            opened.next_before != null ? Number(opened.next_before) : null,
          can_send: opened.room.can_send !== false,
        };
      }

      // Deep link / cold open: load room payload (member-only), then messages.
      try {
        const opened = await fetchCourseTalkRoom(roomId, { signal });
        return {
          room: opened.room,
          offeringTitle: opened.offering?.title || opened.room.name,
          messages: opened.messages || [],
          has_more: Boolean(opened.has_more),
          next_before:
            opened.next_before != null ? Number(opened.next_before) : null,
          can_send: opened.room.can_send !== false,
        };
      } catch {
        const page = await fetchCourseTalkMessages(roomId, { signal });
        return {
          room: existing?.room ?? {
            id: roomId,
            kind: 'course',
            name: '授業トーク',
            offering_id: 0,
            can_send: page.can_send !== false,
            membership_status: 'member',
            latest_id: page.latest_id ?? 0,
            member_count: 0,
          },
          offeringTitle: existing?.offeringTitle || '授業トーク',
          messages: page.messages || [],
          has_more: Boolean(page.has_more),
          next_before:
            page.next_before != null ? Number(page.next_before) : null,
          can_send: page.can_send !== false,
        };
      }
    },
    staleTime: 10_000,
  });

  const title =
    talkQuery.data?.offeringTitle ||
    talkQuery.data?.room.name ||
    '授業トーク';

  const serverMessages = talkQuery.data?.messages ?? [];

  const messages = useMemo(() => {
    const byKey = new Map<string, CourseTalkMessage>();
    for (const m of serverMessages) {
      byKey.set(messageKey(m), m);
    }
    for (const m of localExtras) {
      byKey.set(messageKey(m), m);
    }
    return Array.from(byKey.values()).sort((a, b) => {
      const ta = new Date(a.created_at).getTime();
      const tb = new Date(b.created_at).getTime();
      if (Number.isFinite(tb) && Number.isFinite(ta) && tb !== ta) {
        return tb - ta;
      }
      return b.id - a.id;
    });
  }, [serverMessages, localExtras]);

  useEffect(() => {
    setLocalExtras((prev) =>
      prev.filter((m) => m._failed || m._pending)
    );
  }, [serverMessages]);

  const loadOlder = useCallback(async () => {
    if (!talkQuery.data?.has_more || loadingOlder) return;
    const before = talkQuery.data.next_before;
    if (before == null) return;
    setLoadingOlder(true);
    try {
      const page = await fetchCourseTalkMessages(roomId, { before });
      queryClient.setQueryData<TalkCache>(
        queryKeys.courseTalk(roomId, userId),
        (old) => {
          if (!old) return old;
          const seen = new Set(old.messages.map((m) => m.id));
          const merged = [
            ...(page.messages || []).filter((m) => !seen.has(m.id)),
            ...old.messages,
          ];
          return {
            ...old,
            messages: merged,
            has_more: Boolean(page.has_more),
            next_before:
              page.next_before != null ? Number(page.next_before) : null,
          };
        }
      );
    } finally {
      setLoadingOlder(false);
    }
  }, [loadingOlder, queryClient, roomId, talkQuery.data, userId]);

  const sendMutation = useMutation({
    mutationFn: async (payload: { tempKey: string; body: string }) => {
      const result = await sendCourseTalkMessage(roomId, payload.body);
      return { ...result, tempKey: payload.tempKey };
    },
    onSuccess: (result) => {
      setLocalExtras((prev) =>
        prev.filter((m) => m._tempKey !== result.tempKey)
      );
      queryClient.setQueryData<TalkCache>(
        queryKeys.courseTalk(roomId, userId),
        (old) => {
          if (!old) {
            return {
              room: {
                id: roomId,
                kind: 'course',
                name: '授業トーク',
                offering_id: 0,
                can_send: true,
                membership_status: 'member',
                latest_id: result.message.id,
                member_count: 0,
              },
              offeringTitle: '授業トーク',
              messages: [result.message],
              has_more: false,
              next_before: null,
              can_send: true,
            };
          }
          const withoutDup = old.messages.filter(
            (m) => m.id !== result.message.id
          );
          return {
            ...old,
            messages: [...withoutDup, result.message],
            room: { ...old.room, latest_id: result.message.id },
          };
        }
      );
      requestAnimationFrame(() => {
        listRef.current?.scrollToOffset({ offset: 0, animated: true });
      });
    },
    onError: (_err, vars) => {
      setLocalExtras((prev) =>
        prev.map((m) =>
          m._tempKey === vars.tempKey
            ? { ...m, _pending: false, _failed: true }
            : m
        )
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (messageId: number) =>
      deleteCourseTalkMessage(roomId, messageId),
    onSuccess: (result) => {
      queryClient.setQueryData<TalkCache>(
        queryKeys.courseTalk(roomId, userId),
        (old) => {
          if (!old) return old;
          return {
            ...old,
            messages: old.messages.map((m) =>
              m.id === result.message.id ? result.message : m
            ),
          };
        }
      );
      setLocalExtras((prev) =>
        prev.map((m) =>
          m.id === result.message.id ? { ...result.message } : m
        )
      );
    },
    onError: (err) => {
      Alert.alert(
        '削除に失敗しました',
        err instanceof Error ? err.message : 'もう一度お試しください'
      );
    },
  });

  const confirmDelete = useCallback(
    (message: CourseTalkMessage) => {
      if (!message.is_mine || isTombstone(message) || message._pending) return;
      if (message.id <= 0) return;
      Alert.alert('メッセージを削除', 'このメッセージを削除しますか？', [
        { text: 'キャンセル', style: 'cancel' },
        {
          text: '削除',
          style: 'destructive',
          onPress: () => deleteMutation.mutate(message.id),
        },
      ]);
    },
    [deleteMutation]
  );

  const enqueueSend = useCallback(
    (body: string, reuseTempKey?: string) => {
      const trimmed = body.trim();
      if (!trimmed) return;
      const tempKey = reuseTempKey || `temp-${Date.now()}-${Math.random()}`;
      const optimistic: CourseTalkMessage = {
        id: -Math.floor(Math.random() * 1_000_000_000),
        sender_id: userId,
        sender_name: me?.user?.display_name || '自分',
        sender_initial: (me?.user?.display_name || '自').slice(0, 1),
        avatar_url: '',
        body: trimmed,
        created_at: new Date().toISOString(),
        is_mine: true,
        enrollment_label: '履修中',
        _pending: true,
        _failed: false,
        _tempKey: tempKey,
      };
      setLocalExtras((prev) => {
        const without = prev.filter((m) => m._tempKey !== tempKey);
        return [...without, optimistic];
      });
      if (!reuseTempKey) setDraft('');
      sendMutation.mutate({ tempKey, body: trimmed });
      requestAnimationFrame(() => {
        listRef.current?.scrollToOffset({ offset: 0, animated: true });
      });
    },
    [me?.user?.display_name, sendMutation, userId]
  );

  const renderItem = useCallback(
    ({ item }: { item: CourseTalkMessage }) => {
      const mine = item.is_mine;
      const tombstone = isTombstone(item);
      const canDelete =
        mine && !tombstone && !item._pending && !item._failed && item.id > 0;
      return (
        <View
          style={[styles.bubbleRow, mine ? styles.mineRow : styles.theirsRow]}
        >
          {!mine ? (
            <View style={styles.tinyAvatar}>
              <Text style={styles.tinyAvatarText}>
                {item.sender_initial || item.sender_name.slice(0, 1) || '?'}
              </Text>
            </View>
          ) : (
            <View style={styles.tinyAvatarSpacer} />
          )}
          <View style={styles.bubbleCol}>
            {!mine && !tombstone ? (
              <Text style={styles.senderMeta}>
                {item.sender_name}
                {item.enrollment_label ? ` · ${item.enrollment_label}` : ''}
              </Text>
            ) : null}
            <Pressable
              onLongPress={canDelete ? () => confirmDelete(item) : undefined}
              delayLongPress={350}
              disabled={!canDelete}
              accessibilityRole={canDelete ? 'button' : undefined}
              accessibilityHint={
                canDelete ? '長押しでメッセージを削除' : undefined
              }
            >
              <View
                style={[
                  styles.bubble,
                  mine ? styles.mineBubble : styles.theirsBubble,
                  tombstone && styles.tombstoneBubble,
                  item._failed && styles.failedBubble,
                ]}
              >
                <Text
                  style={[
                    styles.bubbleText,
                    mine && !tombstone && styles.mineText,
                    tombstone && styles.tombstoneText,
                  ]}
                >
                  {tombstone ? tombstoneLabel(item) : item.body}
                </Text>
              </View>
            </Pressable>
            {canDelete ? (
              <Pressable onPress={() => confirmDelete(item)} hitSlop={8}>
                <Text style={styles.deleteMeta}>削除</Text>
              </Pressable>
            ) : null}
            {item._pending ? (
              <Text style={styles.statusMeta}>送信中…</Text>
            ) : null}
            {item._failed ? (
              <Pressable
                onPress={() => enqueueSend(item.body, item._tempKey)}
                hitSlop={8}
              >
                <Text style={styles.retryMeta}>送信失敗 · タップで再試行</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      );
    },
    [confirmDelete, enqueueSend]
  );

  if (!Number.isFinite(roomId) || roomId <= 0) {
    return (
      <StackScreen>
        <Text style={styles.error}>ルームIDが不正です</Text>
      </StackScreen>
    );
  }

  if (status !== 'authenticated') {
    return (
      <StackScreen>
        <View style={styles.center}>
          <Text style={styles.emptyTitle}>ログインが必要です</Text>
        </View>
      </StackScreen>
    );
  }

  const canSend = talkQuery.data?.can_send !== false;

  return (
    <StackScreen>
      <Stack.Screen options={{ title }} />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={keyboardOffset}
      >
        {talkQuery.isPending && messages.length === 0 ? (
          <View style={styles.center}>
            <ActivityIndicator color={brand.wine} />
            <Text style={styles.hint}>トークを読み込み中…</Text>
          </View>
        ) : talkQuery.isError && messages.length === 0 ? (
          <View style={styles.center}>
            <Text style={styles.error}>トークを読み込めませんでした</Text>
            <Pressable
              style={styles.retryBtn}
              onPress={() => void talkQuery.refetch()}
            >
              <Text style={styles.retryBtnText}>再試行</Text>
            </Pressable>
          </View>
        ) : (
          <FlatList
            ref={listRef}
            data={messages}
            inverted
            keyExtractor={messageKey}
            renderItem={renderItem}
            contentContainerStyle={styles.list}
            onEndReached={() => void loadOlder()}
            onEndReachedThreshold={0.2}
            ListFooterComponent={
              loadingOlder ? (
                <View style={styles.olderFooter}>
                  <ActivityIndicator color={brand.wine} />
                </View>
              ) : talkQuery.data?.has_more ? (
                <Pressable
                  style={styles.olderFooter}
                  onPress={() => void loadOlder()}
                >
                  <Text style={styles.hint}>過去のメッセージを読み込む</Text>
                </Pressable>
              ) : undefined
            }
            ListEmptyComponent={
              <View style={styles.emptyChat}>
                <Text style={styles.emptyTitle}>まだメッセージはありません</Text>
                <Text style={styles.hint}>最初のひとことを送ってみましょう</Text>
              </View>
            }
          />
        )}

        <View style={styles.composer}>
          <TextInput
            style={styles.input}
            value={draft}
            onChangeText={setDraft}
            placeholder={canSend ? 'メッセージを入力' : '送信できません'}
            placeholderTextColor={brand.muted}
            editable={canSend}
            multiline
            maxLength={4000}
          />
          <Pressable
            style={[
              styles.sendBtn,
              (!draft.trim() || !canSend) && styles.sendDisabled,
            ]}
            disabled={!draft.trim() || !canSend}
            onPress={() => enqueueSend(draft)}
            accessibilityRole="button"
            accessibilityLabel="送信"
          >
            <Text style={styles.sendText}>送信</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </StackScreen>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: brand.canvas },
  flex: { flex: 1 },
  list: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    flexGrow: 1,
  },
  bubbleRow: {
    flexDirection: 'row',
    marginVertical: spacing.xs,
    maxWidth: '92%',
  },
  mineRow: { alignSelf: 'flex-end' },
  theirsRow: { alignSelf: 'flex-start' },
  tinyAvatar: {
    width: 28,
    height: 28,
    borderRadius: radii.pill,
    backgroundColor: brand.wineSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm,
    marginTop: 18,
  },
  tinyAvatarSpacer: { width: 0 },
  tinyAvatarText: { color: brand.wine, fontWeight: '700', fontSize: 12 },
  bubbleCol: { flexShrink: 1, gap: 2 },
  senderMeta: { ...typography.meta, color: brand.muted, marginBottom: 2 },
  bubble: {
    borderRadius: radii.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  mineBubble: {
    backgroundColor: brand.wine,
    borderBottomRightRadius: 4,
  },
  theirsBubble: {
    backgroundColor: brand.surface,
    borderBottomLeftRadius: 4,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: brand.border,
  },
  failedBubble: { opacity: 0.7 },
  tombstoneBubble: {
    backgroundColor: brand.canvas,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: brand.border,
  },
  bubbleText: { ...typography.body, color: brand.ink },
  mineText: { color: '#fff' },
  tombstoneText: { color: brand.muted, fontStyle: 'italic' },
  statusMeta: { ...typography.meta, color: brand.muted, alignSelf: 'flex-end' },
  deleteMeta: {
    ...typography.meta,
    color: brand.danger,
    alignSelf: 'flex-end',
    fontWeight: '600',
  },
  retryMeta: {
    ...typography.meta,
    color: brand.danger,
    alignSelf: 'flex-end',
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: brand.border,
    backgroundColor: brand.surface,
  },
  input: {
    flex: 1,
    minHeight: 40,
    maxHeight: 120,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: brand.canvas,
    color: brand.ink,
    ...typography.body,
  },
  sendBtn: {
    backgroundColor: brand.wine,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderRadius: radii.sm,
  },
  sendDisabled: { opacity: 0.4 },
  sendText: { color: '#fff', fontWeight: '700' },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    padding: spacing.xl,
  },
  emptyChat: {
    transform: [{ scaleY: -1 }],
    alignItems: 'center',
    paddingVertical: spacing.xxl,
    gap: spacing.sm,
  },
  emptyTitle: { ...typography.section, color: brand.ink, textAlign: 'center' },
  hint: { ...typography.meta, color: brand.muted, textAlign: 'center' },
  error: { ...typography.section, color: brand.danger, textAlign: 'center' },
  retryBtn: {
    backgroundColor: brand.wine,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radii.sm,
  },
  retryBtnText: { color: '#fff', fontWeight: '700' },
  olderFooter: {
    paddingVertical: spacing.md,
    alignItems: 'center',
    transform: [{ scaleY: -1 }],
  },
});
