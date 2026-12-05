import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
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
import { SafeAreaView } from 'react-native-safe-area-context';

import { brand, radii, spacing, typography } from '@/constants/theme';
import {
  fetchRecruitingRoom,
  sendRecruitingMessage,
  type RecruitingChatMessage,
} from '@/src/api/organizations';
import { queryKeys } from '@/src/api/queryKeys';
import { useAuth } from '@/src/auth/AuthProvider';

export default function OrganizationRecruitingChatScreen() {
  const rawId = useLocalSearchParams<{ roomId: string }>().roomId;
  const roomId = Number(rawId);
  const { me, status } = useAuth();
  const userId = me?.user?.id ?? null;
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState('');

  const roomQuery = useQuery({
    queryKey: queryKeys.organizationChat(roomId, userId),
    enabled:
      Number.isFinite(roomId) && roomId > 0 && status === 'authenticated',
    queryFn: ({ signal }) => fetchRecruitingRoom(roomId, { signal }),
    staleTime: 10_000,
  });

  const messages = useMemo(
    () => roomQuery.data?.messages ?? [],
    [roomQuery.data]
  );
  const canSend = Boolean(roomQuery.data?.room?.can_send);

  const sendMutation = useMutation({
    mutationFn: () => sendRecruitingMessage(roomId, draft.trim()),
    onSuccess: (message) => {
      setDraft('');
      queryClient.setQueryData(
        queryKeys.organizationChat(roomId, userId),
        (old: typeof roomQuery.data) => {
          if (!old) return old;
          return {
            ...old,
            messages: [message, ...(old.messages || [])],
            room: {
              ...old.room,
              latest_id: message.id,
            },
          };
        }
      );
    },
  });

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <Stack.Screen
        options={{
          title: roomQuery.data?.room?.name || '団体チャット',
        }}
      />
      {status !== 'authenticated' ? (
        <View style={styles.center}>
          <Text style={styles.hint}>チャットを見るにはログインが必要です</Text>
        </View>
      ) : roomQuery.isPending && !roomQuery.data ? (
        <View style={styles.center}>
          <ActivityIndicator color={brand.wine} />
        </View>
      ) : roomQuery.isError ? (
        <View style={styles.center}>
          <Text style={styles.error}>チャットを開けませんでした</Text>
          <Pressable style={styles.sendBtn} onPress={() => void roomQuery.refetch()}>
            <Text style={styles.sendText}>再試行</Text>
          </Pressable>
        </View>
      ) : (
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          keyboardVerticalOffset={88}
        >
          <Text style={styles.orgMeta}>
            {roomQuery.data?.room.organization_name || ''}
          </Text>
          <FlatList
            data={messages}
            inverted
            keyExtractor={(item: RecruitingChatMessage) => String(item.id)}
            contentContainerStyle={styles.list}
            renderItem={({ item }) => (
              <View
                style={[
                  styles.bubble,
                  item.is_mine ? styles.bubbleMine : styles.bubbleOther,
                ]}
              >
                {!item.is_mine ? (
                  <Text style={styles.sender}>{item.sender_name}</Text>
                ) : null}
                <Text
                  style={[
                    styles.body,
                    item.is_mine ? styles.bodyMine : styles.bodyOther,
                  ]}
                >
                  {item.body}
                </Text>
              </View>
            )}
          />
          <View style={styles.composer}>
            <TextInput
              style={styles.input}
              value={draft}
              onChangeText={setDraft}
              placeholder={canSend ? 'メッセージ' : '送信不可'}
              placeholderTextColor={brand.muted}
              editable={canSend && !sendMutation.isPending}
              multiline
            />
            <Pressable
              style={[
                styles.sendBtn,
                (!canSend || !draft.trim() || sendMutation.isPending) &&
                  styles.disabled,
              ]}
              disabled={!canSend || !draft.trim() || sendMutation.isPending}
              onPress={() => sendMutation.mutate()}
            >
              <Text style={styles.sendText}>送信</Text>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      )}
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
    padding: spacing.lg,
  },
  orgMeta: {
    ...typography.meta,
    color: brand.muted,
    textAlign: 'center',
    paddingVertical: spacing.xs,
  },
  list: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  bubble: {
    maxWidth: '82%',
    marginVertical: 4,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
  },
  bubbleMine: {
    alignSelf: 'flex-end',
    backgroundColor: brand.wine,
  },
  bubbleOther: {
    alignSelf: 'flex-start',
    backgroundColor: brand.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: brand.border,
  },
  sender: { ...typography.meta, color: brand.muted, marginBottom: 2 },
  body: { ...typography.body },
  bodyMine: { color: '#fff' },
  bodyOther: { color: brand.ink },
  composer: {
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: brand.border,
    backgroundColor: brand.surface,
    alignItems: 'flex-end',
  },
  input: {
    flex: 1,
    minHeight: 40,
    maxHeight: 120,
    borderWidth: 1,
    borderColor: brand.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    color: brand.ink,
    ...typography.body,
  },
  sendBtn: {
    backgroundColor: brand.wine,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
  },
  sendText: { color: '#fff', fontWeight: '700' },
  disabled: { opacity: 0.45 },
  hint: { ...typography.body, color: brand.muted },
  error: { ...typography.body, color: '#b00020' },
});
