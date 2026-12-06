import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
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
import { SafeAreaView } from 'react-native-safe-area-context';

import { brand, radii, spacing, typography } from '@/constants/theme';
import { ApiClientError } from '@/src/api/client';
import {
  completeHandover,
  confirmTrade,
  fetchTradeMessages,
  fetchTradeRoom,
  handoverErrorMessage,
  sendTradeMessage,
  type TradeChatMessage,
} from '@/src/api/flea';
import { queryKeys } from '@/src/api/queryKeys';
import { useAuth } from '@/src/auth/AuthProvider';

export default function FleaTradeChatScreen() {
  const rawId = useLocalSearchParams<{ roomId: string }>().roomId;
  const roomId = Number(rawId);
  const { me, status } = useAuth();
  const userId = me?.user?.id ?? null;
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [handoverDone, setHandoverDone] = useState(false);
  const [localMessages, setLocalMessages] = useState<TradeChatMessage[] | null>(
    null
  );

  useEffect(() => {
    if (status === 'bootstrapping') return;
    if (status !== 'authenticated') {
      router.replace('/login');
    }
  }, [status]);

  const roomQuery = useQuery({
    queryKey: queryKeys.fleaTradeRoom(roomId, userId),
    enabled:
      Number.isFinite(roomId) &&
      roomId > 0 &&
      status === 'authenticated' &&
      !handoverDone,
    queryFn: ({ signal }) => fetchTradeRoom(roomId, { signal }),
    staleTime: 8_000,
  });

  const messagesQuery = useQuery({
    queryKey: queryKeys.fleaTradeMessages(roomId, userId),
    enabled:
      Number.isFinite(roomId) &&
      roomId > 0 &&
      status === 'authenticated' &&
      !handoverDone,
    queryFn: ({ signal }) => fetchTradeMessages(roomId, {}, { signal }),
    staleTime: 4_000,
  });

  useEffect(() => {
    if (messagesQuery.data?.messages) {
      setLocalMessages(messagesQuery.data.messages);
    }
  }, [messagesQuery.data?.messages]);

  const room = roomQuery.data?.room;
  const messages = localMessages ?? messagesQuery.data?.messages ?? [];

  const invalidateTrade = useCallback(() => {
    void queryClient.invalidateQueries({
      queryKey: queryKeys.fleaTradeRoom(roomId, userId),
    });
    void queryClient.invalidateQueries({
      queryKey: queryKeys.fleaTradeMessages(roomId, userId),
    });
    void queryClient.invalidateQueries({
      queryKey: queryKeys.fleaTradeInbox(userId),
    });
    if (room?.product?.id) {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.fleaProduct(room.product.id, userId),
      });
    }
  }, [queryClient, room?.product?.id, roomId, userId]);

  const sendMutation = useMutation({
    mutationFn: (body: string) => sendTradeMessage(roomId, body),
    onSuccess: (message) => {
      setDraft('');
      setActionError(null);
      setLocalMessages((prev) => {
        const base = prev ?? [];
        if (base.some((m) => m.id === message.id)) return base;
        return [...base, message];
      });
    },
    onError: (err: Error) => {
      setActionError(err.message || '送信に失敗しました');
    },
  });

  const confirmMutation = useMutation({
    mutationFn: () => confirmTrade(roomId),
    onSuccess: () => {
      setActionError(null);
      invalidateTrade();
      void messagesQuery.refetch().then((res) => {
        if (res.data?.messages) setLocalMessages(res.data.messages);
      });
    },
    onError: (err: Error) => {
      setActionError(err.message || '取引開始に失敗しました');
    },
  });

  const handoverMutation = useMutation({
    mutationFn: () => completeHandover(roomId),
    onSuccess: ({ room: updated, product_status }) => {
      const statusValue = product_status || updated.product.status;
      const soldOk =
        updated.product.is_sold ||
        statusValue === 'sold' ||
        statusValue === 'sold_out';
      if (!soldOk) {
        setActionError(handoverErrorMessage('save_failed'));
        return;
      }
      setActionError(null);
      setHandoverDone(true);
      invalidateTrade();
    },
    onError: (err: Error) => {
      const code =
        err instanceof ApiClientError
          ? err.code
          : err.message || 'handover_failed';
      setActionError(handoverErrorMessage(code));
    },
  });

  const busy =
    sendMutation.isPending ||
    confirmMutation.isPending ||
    handoverMutation.isPending;

  const onSend = () => {
    const body = draft.trim();
    if (!body || !room?.can_send_message || busy) return;
    sendMutation.mutate(body);
  };

  const onConfirm = () => {
    if (busy) return;
    Alert.alert('取引開始', 'この交渉を取引開始（pending）にしますか？', [
      { text: 'キャンセル', style: 'cancel' },
      { text: '開始する', onPress: () => confirmMutation.mutate() },
    ]);
  };

  const onHandover = () => {
    if (busy || handoverDone) return;
    Alert.alert('受け渡し完了', '受け渡し完了として売り切れにしますか？', [
      { text: 'キャンセル', style: 'cancel' },
      { text: '完了する', onPress: () => handoverMutation.mutate() },
    ]);
  };

  const sortedMessages = useMemo(
    () => [...messages].sort((a, b) => a.id - b.id),
    [messages]
  );

  if (!Number.isFinite(roomId) || roomId <= 0) {
    return (
      <SafeAreaView style={styles.safe}>
        <Text style={styles.error}>チャットIDが不正です</Text>
      </SafeAreaView>
    );
  }

  if (status !== 'authenticated') {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <Text style={styles.error}>ログインが必要です</Text>
          <Pressable style={styles.primaryBtn} onPress={() => router.push('/login')}>
            <Text style={styles.primaryBtnText}>ログイン</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  if (handoverDone) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <Text style={styles.completeTitle}>取引完了！</Text>
          <Text style={styles.completeHint}>ありがとう。商品は売り切れになりました。</Text>
          <Pressable
            style={styles.primaryBtn}
            onPress={() => router.replace('/flea/trades')}
          >
            <Text style={styles.primaryBtnText}>取引一覧へ</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={88}
      >
        {roomQuery.isPending && !room ? (
          <View style={styles.center}>
            <ActivityIndicator color={brand.wine} />
          </View>
        ) : roomQuery.isError && !room ? (
          <View style={styles.center}>
            <Text style={styles.error}>チャットを読み込めませんでした</Text>
            <Pressable
              style={styles.retry}
              onPress={() => void roomQuery.refetch()}
            >
              <Text style={styles.retryText}>再試行</Text>
            </Pressable>
          </View>
        ) : room ? (
          <>
            <View style={styles.banner}>
              <Text style={styles.bannerStatus}>{room.trade_status_label}</Text>
              <Text style={styles.bannerTitle} numberOfLines={1}>
                {room.product.name}
              </Text>
              <Text style={styles.bannerMeta} numberOfLines={1}>
                {room.partner?.display_name
                  ? `相手: ${room.partner.display_name}`
                  : '取引チャット'}
                {' · '}¥{room.product.price.toLocaleString('ja-JP')}
              </Text>
              <Pressable
                onPress={() => router.push(`/flea/${room.product.id}`)}
              >
                <Text style={styles.bannerLink}>商品詳細</Text>
              </Pressable>
            </View>

            {actionError ? (
              <Text style={styles.actionError}>{actionError}</Text>
            ) : null}

            {(room.can_confirm_trade || room.can_complete_handover) && (
              <View style={styles.sellerActions}>
                {room.can_confirm_trade ? (
                  <Pressable
                    style={[styles.primaryBtn, busy && styles.btnDisabled]}
                    onPress={onConfirm}
                    disabled={busy}
                  >
                    <Text style={styles.primaryBtnText}>
                      {confirmMutation.isPending
                        ? '処理中…'
                        : '取引を開始する'}
                    </Text>
                  </Pressable>
                ) : null}
                {room.can_complete_handover ? (
                  <Pressable
                    style={[styles.outlineBtn, busy && styles.btnDisabled]}
                    onPress={onHandover}
                    disabled={busy}
                  >
                    <Text style={styles.outlineBtnText}>
                      {handoverMutation.isPending
                        ? '処理中…'
                        : '受け渡し完了'}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            )}

            <FlatList
              style={styles.flex}
              contentContainerStyle={styles.thread}
              data={sortedMessages}
              keyExtractor={(item) => String(item.id)}
              ListEmptyComponent={
                messagesQuery.isPending ? (
                  <ActivityIndicator color={brand.wine} />
                ) : (
                  <Text style={styles.empty}>まだメッセージがありません</Text>
                )
              }
              renderItem={({ item }) =>
                item.is_system ? (
                  <View style={styles.systemBubble}>
                    <Text style={styles.systemText}>{item.body}</Text>
                  </View>
                ) : (
                  <View
                    style={[
                      styles.bubble,
                      item.is_mine ? styles.bubbleMine : styles.bubbleTheirs,
                    ]}
                  >
                    {!item.is_mine ? (
                      <Text style={styles.sender}>{item.sender_name}</Text>
                    ) : null}
                    <Text
                      style={[
                        styles.bubbleBody,
                        item.is_mine && styles.bubbleBodyMine,
                      ]}
                    >
                      {item.body}
                    </Text>
                  </View>
                )
              }
            />

            {room.can_send_message ? (
              <View style={styles.composer}>
                <TextInput
                  style={styles.input}
                  value={draft}
                  onChangeText={setDraft}
                  placeholder="メッセージを入力"
                  placeholderTextColor={brand.muted}
                  multiline
                  editable={!busy}
                />
                <Pressable
                  style={[
                    styles.sendBtn,
                    (!draft.trim() || busy) && styles.btnDisabled,
                  ]}
                  onPress={onSend}
                  disabled={!draft.trim() || busy}
                >
                  <Text style={styles.sendBtnText}>
                    {sendMutation.isPending ? '…' : '送信'}
                  </Text>
                </Pressable>
              </View>
            ) : (
              <View style={styles.composerClosed}>
                <Text style={styles.closedHint}>
                  この取引ではメッセージを送れません
                </Text>
              </View>
            )}
          </>
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: brand.canvas },
  flex: { flex: 1 },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    padding: spacing.xl,
  },
  banner: {
    backgroundColor: brand.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: brand.border,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: 4,
  },
  bannerStatus: { ...typography.badge, color: brand.wine },
  bannerTitle: { ...typography.section, color: brand.ink },
  bannerMeta: { ...typography.meta, color: brand.muted },
  bannerLink: {
    ...typography.meta,
    color: brand.wine,
    fontWeight: '700',
    marginTop: 4,
  },
  sellerActions: {
    padding: spacing.md,
    gap: spacing.sm,
    backgroundColor: brand.wineSoft,
  },
  thread: {
    padding: spacing.lg,
    gap: spacing.sm,
    paddingBottom: spacing.xl,
  },
  systemBubble: {
    alignSelf: 'center',
    backgroundColor: brand.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.sm,
    maxWidth: '90%',
  },
  systemText: {
    ...typography.meta,
    color: brand.muted,
    textAlign: 'center',
  },
  bubble: {
    maxWidth: '82%',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    gap: 2,
  },
  bubbleMine: {
    alignSelf: 'flex-end',
    backgroundColor: brand.wine,
  },
  bubbleTheirs: {
    alignSelf: 'flex-start',
    backgroundColor: brand.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: brand.border,
  },
  sender: { ...typography.meta, color: brand.muted },
  bubbleBody: { ...typography.body, color: brand.ink },
  bubbleBodyMine: { color: '#fff' },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
    padding: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: brand.border,
    backgroundColor: brand.surface,
  },
  composerClosed: {
    padding: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: brand.border,
    backgroundColor: brand.surface,
  },
  closedHint: {
    ...typography.meta,
    color: brand.muted,
    textAlign: 'center',
  },
  input: {
    flex: 1,
    minHeight: 40,
    maxHeight: 120,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: brand.border,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    ...typography.body,
    color: brand.ink,
    backgroundColor: brand.canvas,
  },
  sendBtn: {
    backgroundColor: brand.wine,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.sm,
    minWidth: 64,
    alignItems: 'center',
  },
  sendBtnText: { color: '#fff', fontWeight: '700' },
  primaryBtn: {
    backgroundColor: brand.wine,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.sm,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#fff', fontWeight: '700' },
  outlineBtn: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: brand.wine,
    paddingVertical: spacing.md,
    borderRadius: radii.sm,
    alignItems: 'center',
    backgroundColor: brand.surface,
  },
  outlineBtnText: { color: brand.wine, fontWeight: '700' },
  btnDisabled: { opacity: 0.55 },
  actionError: {
    ...typography.meta,
    color: brand.danger,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  empty: {
    ...typography.body,
    color: brand.muted,
    textAlign: 'center',
    marginTop: spacing.xl,
  },
  completeTitle: { ...typography.title, color: brand.ink },
  completeHint: { ...typography.body, color: brand.muted, textAlign: 'center' },
  error: { ...typography.section, color: brand.danger, textAlign: 'center' },
  retry: {
    backgroundColor: brand.wine,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radii.sm,
  },
  retryText: { color: '#fff', fontWeight: '700' },
});
