import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, Stack, router } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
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
  acceptGroupInvitation,
  declineGroupInvitation,
  fetchGroupMessages,
  fetchGroupRoom,
  sendGroupMessage,
} from '@/src/api/dm';
import type { ChatMessage, GroupRoomDetail } from '@/src/api/dmTypes';
import { queryKeys } from '@/src/api/queryKeys';
import { useAuth } from '@/src/auth/AuthProvider';
import { StackScreen, useStackKeyboardOffset } from '@/src/ui/StackScreen';

const EMPTY_MESSAGES: readonly ChatMessage[] = [];

type GroupRoomCache = {
  room: GroupRoomDetail;
  messages: ChatMessage[];
  has_more: boolean;
  next_before: number | null;
};

function messageKey(m: ChatMessage): string {
  if (m._tempKey) return m._tempKey;
  return String(m.id);
}

export default function GroupRoomScreen() {
  const rawId = useLocalSearchParams<{ roomId: string }>().roomId;
  const roomId = Number(rawId);
  const { me } = useAuth();
  const userId = me?.user?.id ?? null;
  // Reset drafts and pending sends before the first paint of another profile or room.
  return <RoomContent key={`${userId}:${roomId}`} roomId={roomId} />;
}

function RoomContent({ roomId }: { roomId: number }) {
  const { me, status } = useAuth();
  const userId = me?.user?.id ?? null;
  const keyboardOffset = useStackKeyboardOffset();
  const queryClient = useQueryClient();
  const listRef = useRef<FlatList<ChatMessage>>(null);
  const [draft, setDraft] = useState('');
  const [loadingOlder, setLoadingOlder] = useState(false);
  // Extras are pending or failed only. Send success removes its own temp key.
  const [localExtras, setLocalExtras] = useState<ChatMessage[]>([]);
  const [inviteError, setInviteError] = useState<string | null>(null);

  const roomQuery = useQuery({
    queryKey: queryKeys.dmGroupRoom(roomId, userId),
    enabled:
      Number.isFinite(roomId) && roomId > 0 && status === 'authenticated',
    queryFn: async ({ signal }): Promise<GroupRoomCache> => {
      const data = await fetchGroupRoom(roomId, { signal });
      return {
        room: data.room,
        messages: data.messages || [],
        has_more: Boolean(data.has_more),
        next_before:
          data.next_before != null ? Number(data.next_before) : null,
      };
    },
    staleTime: 10_000,
  });

  const roomName = roomQuery.data?.room.name || 'グループ';
  const screenOptions = useMemo(
    () => ({ title: roomName, headerBackTitle: '戻る' }),
    [roomName]
  );
  const serverMessages = roomQuery.data?.messages ?? EMPTY_MESSAGES;
  const membership = roomQuery.data?.room.membership_status;
  const canSend = roomQuery.data?.room.can_send === true;

  const messages = useMemo(() => {
    const byKey = new Map<string, ChatMessage>();
    for (const m of serverMessages) {
      byKey.set(messageKey(m), m);
    }
    for (const m of localExtras) {
      byKey.set(messageKey(m), m);
    }
    return Array.from(byKey.values()).sort((a, b) => {
      const ta = new Date(a.created_at).getTime();
      const tb = new Date(b.created_at).getTime();
      if (tb !== ta) return tb - ta;
      return b.id - a.id;
    });
  }, [serverMessages, localExtras]);

  const invalidateInbox = useCallback(() => {
    void queryClient.invalidateQueries({
      queryKey: queryKeys.dmInbox(userId, 'all'),
    });
  }, [queryClient, userId]);

  const loadOlder = useCallback(async () => {
    if (!roomQuery.data?.has_more || loadingOlder || !canSend) return;
    const before = roomQuery.data.next_before;
    if (before == null) return;
    setLoadingOlder(true);
    try {
      const page = await fetchGroupMessages(roomId, { before });
      queryClient.setQueryData<GroupRoomCache>(
        queryKeys.dmGroupRoom(roomId, userId),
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
      // Keep a dedicated messages key warm for future pollers.
      queryClient.setQueryData(
        queryKeys.dmGroupMessages(roomId, userId),
        page
      );
    } finally {
      setLoadingOlder(false);
    }
  }, [canSend, loadingOlder, queryClient, roomId, roomQuery.data, userId]);

  const sendMutation = useMutation({
    mutationFn: async (payload: { tempKey: string; body: string }) => {
      const result = await sendGroupMessage(roomId, payload.body);
      return { ...result, tempKey: payload.tempKey };
    },
    onSuccess: (result) => {
      setLocalExtras((prev) =>
        prev.filter((m) => m._tempKey !== result.tempKey)
      );
      queryClient.setQueryData<GroupRoomCache>(
        queryKeys.dmGroupRoom(roomId, userId),
        (old) => {
          if (!old) {
            return {
              room: {
                id: roomId,
                kind: 'group',
                name: roomName,
                members: [],
                member_count: 0,
                can_send: true,
                membership_status: 'member',
                invitation: null,
                pending_invites: [],
                latest_id: result.message.id,
              },
              messages: [result.message],
              has_more: false,
              next_before: null,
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
      invalidateInbox();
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

  const acceptMutation = useMutation({
    mutationFn: () => acceptGroupInvitation(roomId),
    onSuccess: (data) => {
      setInviteError(null);
      queryClient.setQueryData<GroupRoomCache>(
        queryKeys.dmGroupRoom(roomId, userId),
        {
          room: data.room,
          messages: data.messages || [],
          has_more: Boolean(data.has_more),
          next_before:
            data.next_before != null ? Number(data.next_before) : null,
        }
      );
      invalidateInbox();
    },
    onError: (err) => {
      setInviteError(
        err instanceof Error ? err.message : '参加に失敗しました'
      );
    },
  });

  const declineMutation = useMutation({
    mutationFn: () => declineGroupInvitation(roomId),
    onSuccess: () => {
      invalidateInbox();
      router.replace('/dm' as never);
    },
    onError: (err) => {
      setInviteError(
        err instanceof Error ? err.message : '辞退に失敗しました'
      );
    },
  });

  const enqueueSend = useCallback(
    (body: string, reuseTempKey?: string) => {
      if (!canSend) return;
      const trimmed = body.trim();
      if (!trimmed) return;
      const tempKey = reuseTempKey || `temp-${Date.now()}-${Math.random()}`;
      const optimistic: ChatMessage = {
        id: -Math.floor(Math.random() * 1_000_000_000),
        sender_id: userId,
        sender_name: me?.user?.display_name || '自分',
        sender_initial: (me?.user?.display_name || '自').slice(0, 1),
        avatar_url: '',
        body: trimmed,
        created_at: new Date().toISOString(),
        is_mine: true,
        is_read: false,
        message_kind: 'text',
        share: null,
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
    [canSend, me?.user?.display_name, sendMutation, userId]
  );

  const renderItem = useCallback(
    ({ item }: { item: ChatMessage }) => {
      const mine = item.is_mine;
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
            {!mine ? (
              <Text style={styles.senderMeta}>{item.sender_name}</Text>
            ) : null}
            {item.reply_to ? (
              <Text style={styles.replyMeta} numberOfLines={1}>
                {item.reply_to.sender_name}: {item.reply_to.text_preview}
              </Text>
            ) : null}
            <View
              style={[
                styles.bubble,
                mine ? styles.mineBubble : styles.theirsBubble,
                item._failed && styles.failedBubble,
              ]}
            >
              <Text style={[styles.bubbleText, mine && styles.mineText]}>
                {item.body}
              </Text>
            </View>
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
    [enqueueSend]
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

  const pendingInvite = membership === 'pending_invite';
  const memberCount = roomQuery.data?.room.member_count ?? 0;

  return (
    <StackScreen>
      <Stack.Screen options={screenOptions} />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={keyboardOffset}
      >
        {roomQuery.isPending && messages.length === 0 && !pendingInvite ? (
          <View style={styles.center}>
            <ActivityIndicator color={brand.wine} />
            <Text style={styles.hint}>グループを読み込み中…</Text>
          </View>
        ) : roomQuery.isError && messages.length === 0 && !pendingInvite ? (
          <View style={styles.center}>
            <Text style={styles.error}>グループを読み込めませんでした</Text>
            <Pressable
              style={styles.retryBtn}
              onPress={() => void roomQuery.refetch()}
            >
              <Text style={styles.retryBtnText}>再試行</Text>
            </Pressable>
          </View>
        ) : (
          <>
            {memberCount > 0 ? (
              <Text style={styles.memberBar}>
                メンバー {memberCount}人
                {pendingInvite ? ' · 招待待ち' : ''}
              </Text>
            ) : null}

            {pendingInvite ? (
              <View style={styles.inviteBanner}>
                <Text style={styles.inviteTitle}>
                  {roomQuery.data?.room.invitation?.inviter?.display_name ||
                    'メンバー'}
                  さんからグループに招待されています
                </Text>
                <Text style={styles.hint}>
                  参加するとメッセージを確認できます。
                </Text>
                {inviteError ? (
                  <Text style={styles.errorInline}>{inviteError}</Text>
                ) : null}
                <View style={styles.inviteActions}>
                  <Pressable
                    style={[
                      styles.declineBtn,
                      declineMutation.isPending && styles.sendDisabled,
                    ]}
                    disabled={
                      acceptMutation.isPending || declineMutation.isPending
                    }
                    onPress={() => declineMutation.mutate()}
                  >
                    <Text style={styles.declineText}>辞退</Text>
                  </Pressable>
                  <Pressable
                    style={[
                      styles.retryBtn,
                      acceptMutation.isPending && styles.sendDisabled,
                    ]}
                    disabled={
                      acceptMutation.isPending || declineMutation.isPending
                    }
                    onPress={() => acceptMutation.mutate()}
                  >
                    <Text style={styles.retryBtnText}>
                      {acceptMutation.isPending ? '参加中…' : '参加する'}
                    </Text>
                  </Pressable>
                </View>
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
                  ) : roomQuery.data?.has_more ? (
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
                    <Text style={styles.emptyTitle}>
                      まだメッセージはありません
                    </Text>
                    <Text style={styles.hint}>
                      最初のひとことを送ってみましょう
                    </Text>
                  </View>
                }
              />
            )}
          </>
        )}

        {!pendingInvite ? (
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
        ) : null}
      </KeyboardAvoidingView>
    </StackScreen>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: brand.canvas },
  flex: { flex: 1 },
  memberBar: {
    ...typography.meta,
    color: brand.muted,
    textAlign: 'center',
    paddingVertical: spacing.xs + 2,
    backgroundColor: brand.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: brand.border,
  },
  inviteBanner: {
    margin: spacing.lg,
    padding: spacing.lg,
    backgroundColor: brand.surface,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: brand.border,
    gap: spacing.sm,
  },
  inviteTitle: { ...typography.section, color: brand.ink, fontSize: 15 },
  inviteActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  declineBtn: {
    backgroundColor: brand.canvas,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: brand.border,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radii.sm,
  },
  declineText: { color: brand.ink, fontWeight: '700' },
  errorInline: { ...typography.meta, color: brand.danger },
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
  replyMeta: {
    ...typography.meta,
    color: brand.muted,
    marginBottom: 2,
    maxWidth: 240,
  },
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
  bubbleText: { ...typography.body, color: brand.ink },
  mineText: { color: '#fff' },
  statusMeta: { ...typography.meta, color: brand.muted, alignSelf: 'flex-end' },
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
