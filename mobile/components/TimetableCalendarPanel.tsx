import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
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

import { brand, radii, spacing, typography } from '@/constants/theme';
import {
  buildMonthCells,
  createCalendarEvent,
  deleteCalendarEvent,
  fetchCalendarMonth,
  formatDayHeading,
  formatMonthTitle,
  jsWeekdayToTimetableDayIndex,
  PERIOD_TIME_LABELS,
  toDateKey,
  updateCalendarEvent,
  type CalendarEventInput,
} from '@/src/api/calendar';
import { queryKeys } from '@/src/api/queryKeys';
import { TIMETABLE_PERIODS, type TimetableSlotEntry } from '@/src/api/timetable';

type Props = {
  slots: Record<string, TimetableSlotEntry>;
  userId: number | null;
  authenticated: boolean;
};

type ClassItem = {
  key: string;
  timeLabel: string;
  periodLabel: string;
  name: string;
  room: string;
};

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'] as const;

function emptyDraft(dateKey: string): CalendarEventInput {
  return {
    title: '',
    date: dateKey,
    start_time: '',
    end_time: '',
    memo: '',
    category: 'other',
  };
}

function classesForDate(
  dateKey: string,
  slots: Record<string, TimetableSlotEntry>
): ClassItem[] {
  const d = new Date(
    Number(dateKey.slice(0, 4)),
    Number(dateKey.slice(5, 7)) - 1,
    Number(dateKey.slice(8, 10))
  );
  const dayIndex = jsWeekdayToTimetableDayIndex(d.getDay());
  if (dayIndex == null) return [];
  const items: ClassItem[] = [];
  for (const period of TIMETABLE_PERIODS) {
    const slotKey = `p${period}-d${dayIndex}`;
    const entry = slots[slotKey];
    if (!entry?.name) continue;
    items.push({
      key: slotKey,
      timeLabel: PERIOD_TIME_LABELS[period] || `${period}限`,
      periodLabel: `${period}限`,
      name: entry.name,
      room: entry.room || '',
    });
  }
  return items;
}

export function TimetableCalendarPanel({
  slots,
  userId,
  authenticated,
}: Props) {
  const todayKey = toDateKey(new Date());
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() + 1 };
  });
  const [selectedKey, setSelectedKey] = useState(todayKey);
  const [editor, setEditor] = useState<null | {
    mode: 'create' | 'edit';
    draft: CalendarEventInput;
    eventId?: number;
  }>(null);

  const queryClient = useQueryClient();
  const monthQuery = useQuery({
    queryKey: queryKeys.calendarMonth(userId, cursor.year, cursor.month),
    enabled: authenticated,
    queryFn: ({ signal }) =>
      fetchCalendarMonth(cursor.year, cursor.month, { signal }),
    staleTime: 15_000,
  });

  const cells = useMemo(
    () => buildMonthCells(cursor.year, cursor.month),
    [cursor.year, cursor.month]
  );
  const dots = monthQuery.data?.dots ?? {};
  const dayEvents = monthQuery.data?.by_date?.[selectedKey] ?? [];
  const dayClasses = useMemo(
    () => classesForDate(selectedKey, slots),
    [selectedKey, slots]
  );
  const categories = monthQuery.data?.categories ?? [];

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!editor) throw new Error('no_editor');
      const draft = {
        ...editor.draft,
        title: editor.draft.title.trim(),
      };
      if (!draft.title) throw new Error('title_required');
      if (editor.mode === 'edit' && editor.eventId != null) {
        return updateCalendarEvent(editor.eventId, draft);
      }
      return createCalendarEvent(draft);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.calendarMonth(userId, cursor.year, cursor.month),
      });
      setEditor(null);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteCalendarEvent(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.calendarMonth(userId, cursor.year, cursor.month),
      });
    },
  });

  const shiftMonth = (delta: number) => {
    setCursor((prev) => {
      const date = new Date(prev.year, prev.month - 1 + delta, 1);
      return { year: date.getFullYear(), month: date.getMonth() + 1 };
    });
  };

  if (!authenticated) {
    return (
      <View style={styles.center}>
        <Text style={styles.note}>カレンダー予定はログイン後に利用できます</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.scrollContent}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.nav}>
        <Pressable style={styles.navBtn} onPress={() => shiftMonth(-1)}>
          <Text style={styles.navBtnText}>‹</Text>
        </Pressable>
        <Text style={styles.monthTitle}>
          {formatMonthTitle(cursor.year, cursor.month)}
        </Text>
        <Pressable style={styles.navBtn} onPress={() => shiftMonth(1)}>
          <Text style={styles.navBtnText}>›</Text>
        </Pressable>
        <Pressable
          style={styles.todayBtn}
          onPress={() => {
            const now = new Date();
            setCursor({ year: now.getFullYear(), month: now.getMonth() + 1 });
            setSelectedKey(todayKey);
          }}
        >
          <Text style={styles.todayBtnText}>今日</Text>
        </Pressable>
      </View>

      <View style={styles.weekdays}>
        {WEEKDAYS.map((w) => (
          <Text key={w} style={styles.weekday}>
            {w}
          </Text>
        ))}
      </View>

      {monthQuery.isPending && !monthQuery.data ? (
        <View style={styles.center}>
          <ActivityIndicator color={brand.wine} />
        </View>
      ) : monthQuery.isError && !monthQuery.data ? (
        <View style={styles.center}>
          <Text style={styles.error}>カレンダーを読み込めませんでした</Text>
          <Pressable
            style={styles.retry}
            onPress={() => void monthQuery.refetch()}
          >
            <Text style={styles.retryText}>再試行</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.grid}>
          {cells.map((cell, idx) => {
            if (!cell.dateKey) {
              return <View key={`pad-${idx}`} style={[styles.cell, styles.pad]} />;
            }
            const selected = cell.dateKey === selectedKey;
            const dot = dots[cell.dateKey];
            return (
              <Pressable
                key={cell.dateKey}
                style={[styles.cell, selected && styles.cellSelected]}
                onPress={() => setSelectedKey(cell.dateKey!)}
              >
                <Text
                  style={[
                    styles.dayNum,
                    cell.dateKey === todayKey && styles.dayToday,
                  ]}
                >
                  {cell.day}
                </Text>
                {dot ? <View style={styles.dot} /> : null}
              </Pressable>
            );
          })}
        </View>
      )}

      <View style={styles.agenda}>
        <View style={styles.agendaHead}>
          <Text style={styles.agendaTitle}>{formatDayHeading(selectedKey)}</Text>
          <Pressable
            style={styles.addBtn}
            onPress={() =>
              setEditor({ mode: 'create', draft: emptyDraft(selectedKey) })
            }
          >
            <Text style={styles.addBtnText}>予定を追加</Text>
          </Pressable>
        </View>

        {dayClasses.length === 0 && dayEvents.length === 0 ? (
          <Text style={styles.empty}>この日の予定はありません</Text>
        ) : null}

        {dayClasses.map((item) => (
          <View key={item.key} style={styles.item}>
            <Text style={styles.itemTime}>
              {item.timeLabel}
              <Text style={styles.itemPeriod}> · {item.periodLabel}</Text>
            </Text>
            <View style={styles.itemBody}>
              <Text style={styles.itemTitle}>{item.name}</Text>
              {item.room ? (
                <Text style={styles.itemMeta}>{item.room}</Text>
              ) : null}
              <Text style={styles.badge}>時間割</Text>
            </View>
          </View>
        ))}

        {dayEvents.map((event) => (
          <View key={event.id} style={styles.item}>
            <Pressable
              style={styles.itemPress}
              onPress={() =>
                setEditor({
                  mode: 'edit',
                  eventId: event.id,
                  draft: {
                    title: event.title,
                    date: event.date,
                    start_time: event.start_time,
                    end_time: event.end_time,
                    memo: event.memo,
                    category: event.category,
                  },
                })
              }
            >
              <Text style={styles.itemTime}>
                {event.start_time || '終日'}
                {event.end_time ? `–${event.end_time}` : ''}
              </Text>
              <View style={styles.itemBody}>
                <Text style={styles.itemTitle}>{event.title}</Text>
                <Text style={styles.itemMeta}>{event.category_label}</Text>
                {event.memo ? (
                  <Text style={styles.itemMeta} numberOfLines={2}>
                    {event.memo}
                  </Text>
                ) : null}
              </View>
            </Pressable>
            <Pressable
              style={styles.deleteBtn}
              onPress={() => deleteMutation.mutate(event.id)}
              disabled={deleteMutation.isPending}
            >
              <Text style={styles.deleteBtnText}>削除</Text>
            </Pressable>
          </View>
        ))}
      </View>

      <EventEditorModal
        editor={editor}
        categories={categories}
        saving={saveMutation.isPending}
        error={
          saveMutation.isError
            ? saveMutation.error instanceof Error
              ? saveMutation.error.message
              : '保存に失敗しました'
            : null
        }
        onChange={(patch) =>
          setEditor((prev) =>
            prev ? { ...prev, draft: { ...prev.draft, ...patch } } : prev
          )
        }
        onClose={() => {
          setEditor(null);
          saveMutation.reset();
        }}
        onSave={() => saveMutation.mutate()}
      />
    </ScrollView>
  );
}

function EventEditorModal({
  editor,
  categories,
  saving,
  error,
  onChange,
  onClose,
  onSave,
}: {
  editor: null | {
    mode: 'create' | 'edit';
    draft: CalendarEventInput;
    eventId?: number;
  };
  categories: Array<{ value: string; label: string }>;
  saving: boolean;
  error: string | null;
  onChange: (patch: Partial<CalendarEventInput>) => void;
  onClose: () => void;
  onSave: () => void;
}) {
  return (
    <Modal
      visible={editor != null}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.modalBackdrop}>
        <View style={styles.modalCard}>
          <Text style={styles.modalTitle}>
            {editor?.mode === 'edit' ? '予定を編集' : '予定を追加'}
          </Text>
          <Text style={styles.modalLabel}>タイトル</Text>
          <TextInput
            style={styles.modalInput}
            value={editor?.draft.title ?? ''}
            onChangeText={(title) => onChange({ title })}
            placeholder="例: 課題提出"
            placeholderTextColor={brand.muted}
            editable={!saving}
          />
          <Text style={styles.modalLabel}>日付 (YYYY-MM-DD)</Text>
          <TextInput
            style={styles.modalInput}
            value={editor?.draft.date ?? ''}
            onChangeText={(date) => onChange({ date })}
            placeholder="2026-12-07"
            placeholderTextColor={brand.muted}
            editable={!saving}
            autoCapitalize="none"
          />
          <View style={styles.timeRow}>
            <View style={styles.timeCol}>
              <Text style={styles.modalLabel}>開始 (HH:MM)</Text>
              <TextInput
                style={styles.modalInput}
                value={editor?.draft.start_time ?? ''}
                onChangeText={(start_time) => onChange({ start_time })}
                placeholder="13:00"
                placeholderTextColor={brand.muted}
                editable={!saving}
                autoCapitalize="none"
              />
            </View>
            <View style={styles.timeCol}>
              <Text style={styles.modalLabel}>終了 (HH:MM)</Text>
              <TextInput
                style={styles.modalInput}
                value={editor?.draft.end_time ?? ''}
                onChangeText={(end_time) => onChange({ end_time })}
                placeholder="14:00"
                placeholderTextColor={brand.muted}
                editable={!saving}
                autoCapitalize="none"
              />
            </View>
          </View>
          <Text style={styles.modalLabel}>カテゴリ</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.catRow}
          >
            {categories.map((cat) => {
              const active = (editor?.draft.category || 'other') === cat.value;
              return (
                <Pressable
                  key={cat.value}
                  style={[styles.catChip, active && styles.catChipActive]}
                  onPress={() => onChange({ category: cat.value })}
                  disabled={saving}
                >
                  <Text
                    style={[styles.catChipText, active && styles.catChipTextActive]}
                  >
                    {cat.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
          <Text style={styles.modalLabel}>メモ</Text>
          <TextInput
            style={[styles.modalInput, styles.memoInput]}
            value={editor?.draft.memo ?? ''}
            onChangeText={(memo) => onChange({ memo })}
            placeholder="任意"
            placeholderTextColor={brand.muted}
            editable={!saving}
            multiline
          />
          {error ? <Text style={styles.modalError}>{error}</Text> : null}
          <View style={styles.modalActions}>
            <Pressable style={styles.modalGhost} onPress={onClose} disabled={saving}>
              <Text style={styles.modalGhostText}>閉じる</Text>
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

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  scrollContent: { paddingBottom: spacing.xxl },
  center: {
    paddingVertical: spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  note: { ...typography.body, color: brand.muted, textAlign: 'center' },
  nav: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  navBtn: {
    width: 36,
    height: 36,
    borderRadius: radii.sm,
    backgroundColor: brand.wineSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navBtnText: { fontSize: 22, color: brand.wine, fontWeight: '700' },
  monthTitle: { ...typography.section, color: brand.ink, flex: 1 },
  todayBtn: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: brand.border,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    backgroundColor: brand.surface,
  },
  todayBtnText: { ...typography.meta, color: brand.ink, fontWeight: '700' },
  weekdays: {
    flexDirection: 'row',
    paddingHorizontal: spacing.md,
    marginBottom: spacing.xs,
  },
  weekday: {
    flex: 1,
    textAlign: 'center',
    ...typography.meta,
    color: brand.muted,
    fontWeight: '700',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: spacing.md,
  },
  cell: {
    width: `${100 / 7}%`,
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.sm,
  },
  pad: { opacity: 0 },
  cellSelected: { backgroundColor: brand.wineSoft },
  dayNum: { ...typography.body, color: brand.ink, fontWeight: '600' },
  dayToday: { color: brand.wine, fontWeight: '800' },
  dot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: brand.wine,
    marginTop: 2,
  },
  agenda: {
    marginTop: spacing.md,
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
  },
  agendaHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  agendaTitle: { ...typography.section, color: brand.ink, flex: 1 },
  addBtn: {
    backgroundColor: brand.wine,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  addBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  empty: { ...typography.body, color: brand.muted, paddingVertical: spacing.md },
  item: {
    backgroundColor: brand.surface,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: brand.border,
    padding: spacing.md,
    gap: spacing.xs,
  },
  itemPress: { gap: spacing.xs },
  itemTime: { ...typography.meta, color: brand.muted, fontWeight: '700' },
  itemPeriod: { fontWeight: '500' },
  itemBody: { gap: 2 },
  itemTitle: { ...typography.body, color: brand.ink, fontWeight: '600' },
  itemMeta: { ...typography.meta, color: brand.muted },
  badge: {
    alignSelf: 'flex-start',
    marginTop: 4,
    overflow: 'hidden',
    backgroundColor: brand.wineSoft,
    color: brand.wine,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radii.sm,
    fontSize: typography.badge.fontSize,
    fontWeight: typography.badge.fontWeight,
    lineHeight: typography.badge.lineHeight,
  },
  deleteBtn: { alignSelf: 'flex-end', paddingVertical: spacing.xs },
  deleteBtnText: { ...typography.meta, color: brand.danger, fontWeight: '700' },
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
    maxHeight: '90%',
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
  memoInput: { minHeight: 72, textAlignVertical: 'top' },
  timeRow: { flexDirection: 'row', gap: spacing.sm },
  timeCol: { flex: 1 },
  catRow: { gap: spacing.sm, paddingVertical: spacing.xs },
  catChip: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: brand.border,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    backgroundColor: brand.canvas,
  },
  catChipActive: {
    backgroundColor: brand.wineSoft,
    borderColor: brand.wine,
  },
  catChipText: { ...typography.meta, color: brand.muted, fontWeight: '600' },
  catChipTextActive: { color: brand.wine, fontWeight: '700' },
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
