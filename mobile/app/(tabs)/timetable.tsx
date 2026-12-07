import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { TimetableCalendarPanel } from '@/components/TimetableCalendarPanel';
import { brand, radii, spacing, typography } from '@/constants/theme';
import { queryKeys } from '@/src/api/queryKeys';
import {
  fetchTimetableSlots,
  saveTimetableSlot,
  setTimetableVisibility,
  slotKeyFor,
  TIMETABLE_DAYS,
  TIMETABLE_PERIODS,
} from '@/src/api/timetable';
import { useAuth } from '@/src/auth/AuthProvider';

type EditState = {
  slot_key: string;
  name: string;
  room: string;
  dayLabel: string;
  periodLabel: string;
};

type SectionId = 'timetable' | 'calendar';

const SECTIONS: Array<{ id: SectionId; label: string }> = [
  { id: 'timetable', label: '時間割' },
  { id: 'calendar', label: 'カレンダー' },
];

export default function TimetableScreen() {
  const { me, status } = useAuth();
  const userId = me?.user?.id ?? null;
  const queryClient = useQueryClient();
  const [edit, setEdit] = useState<EditState | null>(null);
  const [section, setSection] = useState<SectionId>('timetable');

  const slotsQuery = useQuery({
    queryKey: queryKeys.timetableSlots(userId),
    enabled: status !== 'bootstrapping',
    queryFn: ({ signal }) => fetchTimetableSlots({ signal }),
    staleTime: 15_000,
  });

  const slots = slotsQuery.data?.slots ?? {};
  const isPublic = slotsQuery.data?.is_timetable_public ?? false;

  const saveMutation = useMutation({
    mutationFn: (input: { slot_key: string; name: string; room: string }) =>
      saveTimetableSlot(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.timetableSlots(userId),
      });
      setEdit(null);
    },
  });

  const visibilityMutation = useMutation({
    mutationFn: () => setTimetableVisibility(!isPublic),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.timetableSlots(userId),
      });
    },
  });

  const openEdit = useCallback(
    (period: number, dayIndex: number) => {
      const key = slotKeyFor(period, dayIndex);
      const entry = slots[key];
      setEdit({
        slot_key: key,
        name: entry?.name ?? '',
        room: entry?.room ?? '',
        dayLabel: TIMETABLE_DAYS[dayIndex],
        periodLabel: `${period}限`,
      });
    },
    [slots]
  );

  const filledCount = useMemo(
    () => Object.values(slots).filter((s) => s.name || s.room).length,
    [slots]
  );

  return (
    <SafeAreaView style={styles.safe} edges={[]}>
      <View style={styles.sectionBar}>
        {SECTIONS.map((item) => {
          const active = section === item.id;
          return (
            <Pressable
              key={item.id}
              style={[styles.sectionTab, active && styles.sectionTabActive]}
              onPress={() => setSection(item.id)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
            >
              <Text
                style={[
                  styles.sectionTabText,
                  active && styles.sectionTabTextActive,
                ]}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {section === 'calendar' ? (
        <TimetableCalendarPanel
          slots={slots}
          userId={userId}
          authenticated={status === 'authenticated'}
        />
      ) : (
        <>
          <View style={styles.header}>
            <Text style={styles.title}>自分の時間割</Text>
            <Text style={styles.lead}>
              マスをタップして科目名・教室を編集（{filledCount}コマ）
            </Text>
            <Text style={styles.syncNote}>
              履修登録した授業は時間割に反映されます。表示が古いときは下の更新を使ってください。
            </Text>
            <View style={styles.headerActions}>
              <Pressable
                style={styles.visibility}
                onPress={() => visibilityMutation.mutate()}
                disabled={visibilityMutation.isPending}
              >
                <Text style={styles.visibilityText}>
                  {isPublic ? '公開中' : '非公開'} · タップで切替
                </Text>
              </Pressable>
              <Pressable
                style={styles.refresh}
                onPress={() => void slotsQuery.refetch()}
                disabled={slotsQuery.isFetching}
              >
                <Text style={styles.refreshText}>
                  {slotsQuery.isFetching ? '更新中…' : '履修枠を更新'}
                </Text>
              </Pressable>
            </View>
          </View>

          {slotsQuery.isPending && !slotsQuery.data ? (
            <View style={styles.center}>
              <ActivityIndicator color={brand.wine} />
            </View>
          ) : slotsQuery.isError && !slotsQuery.data ? (
            <View style={styles.center}>
              <Text style={styles.error}>時間割を読み込めませんでした</Text>
              <Pressable
                style={styles.retry}
                onPress={() => void slotsQuery.refetch()}
              >
                <Text style={styles.retryText}>再試行</Text>
              </Pressable>
            </View>
          ) : (
            <ScrollView
              horizontal
              contentContainerStyle={styles.gridScroll}
              showsHorizontalScrollIndicator={false}
            >
              <View>
                <View style={styles.gridRow}>
                  <View style={[styles.cell, styles.corner]} />
                  {TIMETABLE_DAYS.map((day) => (
                    <View key={day} style={[styles.cell, styles.headCell]}>
                      <Text style={styles.headText}>{day}</Text>
                    </View>
                  ))}
                </View>
                {TIMETABLE_PERIODS.map((period) => (
                  <View key={period} style={styles.gridRow}>
                    <View style={[styles.cell, styles.headCell]}>
                      <Text style={styles.headText}>{period}</Text>
                    </View>
                    {TIMETABLE_DAYS.map((_, dayIndex) => {
                      const key = slotKeyFor(period, dayIndex);
                      const entry = slots[key];
                      return (
                        <Pressable
                          key={key}
                          style={[styles.cell, entry?.name && styles.cellFilled]}
                          onPress={() => openEdit(period, dayIndex)}
                        >
                          <Text style={styles.cellName} numberOfLines={2}>
                            {entry?.name || '＋'}
                          </Text>
                          {entry?.room ? (
                            <Text style={styles.cellRoom} numberOfLines={1}>
                              {entry.room}
                            </Text>
                          ) : null}
                        </Pressable>
                      );
                    })}
                  </View>
                ))}
              </View>
            </ScrollView>
          )}

          <SlotEditModal
            edit={edit}
            saving={saveMutation.isPending}
            error={
              saveMutation.isError
                ? saveMutation.error instanceof Error
                  ? saveMutation.error.message
                  : '保存に失敗しました'
                : null
            }
            onChange={(patch) =>
              setEdit((prev) => (prev ? { ...prev, ...patch } : prev))
            }
            onClose={() => {
              setEdit(null);
              saveMutation.reset();
            }}
            onSave={() => {
              if (!edit) return;
              saveMutation.mutate({
                slot_key: edit.slot_key,
                name: edit.name,
                room: edit.room,
              });
            }}
            onClear={() => {
              if (!edit) return;
              saveMutation.mutate({
                slot_key: edit.slot_key,
                name: '',
                room: '',
              });
            }}
          />
        </>
      )}
    </SafeAreaView>
  );
}

function SlotEditModal({
  edit,
  saving,
  error,
  onChange,
  onClose,
  onSave,
  onClear,
}: {
  edit: EditState | null;
  saving: boolean;
  error: string | null;
  onChange: (patch: Partial<EditState>) => void;
  onClose: () => void;
  onSave: () => void;
  onClear: () => void;
}) {
  return (
    <Modal
      visible={edit != null}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.modalBackdrop}>
        <View style={styles.modalCard}>
          <Text style={styles.modalTitle}>
            {edit ? `${edit.dayLabel}曜 ${edit.periodLabel}` : ''}
          </Text>
          <Text style={styles.modalLabel}>科目名</Text>
          <TextInput
            style={styles.modalInput}
            value={edit?.name ?? ''}
            onChangeText={(name) => onChange({ name })}
            placeholder="例: ミクロ経済学入門"
            placeholderTextColor={brand.muted}
            editable={!saving}
          />
          <Text style={styles.modalLabel}>教室</Text>
          <TextInput
            style={styles.modalInput}
            value={edit?.room ?? ''}
            onChangeText={(room) => onChange({ room })}
            placeholder="例: 3号館301"
            placeholderTextColor={brand.muted}
            editable={!saving}
          />
          {error ? <Text style={styles.modalError}>{error}</Text> : null}
          <View style={styles.modalActions}>
            <Pressable style={styles.modalGhost} onPress={onClose} disabled={saving}>
              <Text style={styles.modalGhostText}>閉じる</Text>
            </Pressable>
            <Pressable style={styles.modalGhost} onPress={onClear} disabled={saving}>
              <Text style={[styles.modalGhostText, { color: brand.danger }]}>
                クリア
              </Text>
            </Pressable>
            <Pressable
              style={[styles.modalPrimary, saving && styles.disabled]}
              onPress={onSave}
              disabled={saving}
            >
              <Text style={styles.modalPrimaryText}>
                {saving ? '保存中…' : '保存'}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const CELL_W = 72;
const CELL_H = 64;

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: brand.canvas },
  sectionBar: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
    backgroundColor: brand.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: brand.border,
  },
  sectionTab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderRadius: radii.sm,
    backgroundColor: brand.canvas,
  },
  sectionTabActive: { backgroundColor: brand.wineSoft },
  sectionTabText: { ...typography.meta, color: brand.muted, fontWeight: '700' },
  sectionTabTextActive: { color: brand.wine },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    gap: spacing.xs,
    backgroundColor: brand.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: brand.border,
  },
  title: { ...typography.title, color: brand.ink },
  lead: { ...typography.meta, color: brand.muted },
  syncNote: { ...typography.meta, color: brand.muted, marginTop: spacing.xs },
  headerActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.xs,
    alignItems: 'center',
  },
  visibility: {
    alignSelf: 'flex-start',
    backgroundColor: brand.wineSoft,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.sm,
  },
  visibilityText: { ...typography.meta, color: brand.wine, fontWeight: '700' },
  refresh: {
    alignSelf: 'flex-start',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: brand.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.sm,
    backgroundColor: brand.canvas,
  },
  refreshText: { ...typography.meta, color: brand.ink, fontWeight: '700' },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  gridScroll: { padding: spacing.md },
  gridRow: { flexDirection: 'row' },
  cell: {
    width: CELL_W,
    height: CELL_H,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: brand.border,
    backgroundColor: brand.surface,
    padding: 4,
    justifyContent: 'center',
  },
  corner: { backgroundColor: brand.canvas },
  headCell: {
    alignItems: 'center',
    backgroundColor: brand.wineSoft,
  },
  headText: { ...typography.meta, color: brand.wine, fontWeight: '700' },
  cellFilled: { backgroundColor: '#FFF8F9' },
  cellName: { ...typography.meta, color: brand.ink, fontSize: 11 },
  cellRoom: { ...typography.meta, color: brand.muted, fontSize: 10, marginTop: 2 },
  error: { ...typography.section, color: brand.danger },
  retry: {
    backgroundColor: brand.wine,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radii.sm,
  },
  retryText: { color: '#fff', fontWeight: '700' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,20,25,0.45)',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  modalCard: {
    backgroundColor: brand.surface,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  modalTitle: { ...typography.section, color: brand.ink },
  modalLabel: { ...typography.meta, color: brand.muted, marginTop: spacing.xs },
  modalInput: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: brand.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    ...typography.body,
    color: brand.ink,
    backgroundColor: brand.canvas,
  },
  modalError: { ...typography.meta, color: brand.danger },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  modalGhost: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  modalGhostText: { ...typography.body, color: brand.muted, fontWeight: '600' },
  modalPrimary: {
    backgroundColor: brand.wine,
    borderRadius: radii.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  modalPrimaryText: { color: '#fff', fontWeight: '700' },
  disabled: { opacity: 0.5 },
});
