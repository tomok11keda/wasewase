import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { brand, spacing, typography } from '@/constants/theme';
import {
  slotKeyFor,
  TIMETABLE_DAYS,
  TIMETABLE_PERIODS,
  type TimetableSlotEntry,
} from '@/src/api/timetable';

const CELL_W = 72;
const CELL_H = 64;

type Props = {
  slots: Record<string, TimetableSlotEntry>;
};

/** Read-only grid shared by other-user timetable surfaces (no edit affordance). */
export function TimetableReadOnlyGrid({ slots }: Props) {
  return (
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
                <View
                  key={key}
                  style={[styles.cell, entry?.name ? styles.cellFilled : null]}
                  accessibilityLabel={
                    entry?.name
                      ? `${TIMETABLE_DAYS[dayIndex]}${period}限 ${entry.name}`
                      : `${TIMETABLE_DAYS[dayIndex]}${period}限 空き`
                  }
                >
                  <Text style={styles.cellName} numberOfLines={2}>
                    {entry?.name || '—'}
                  </Text>
                  {entry?.room ? (
                    <Text style={styles.cellRoom} numberOfLines={1}>
                      {entry.room}
                    </Text>
                  ) : null}
                </View>
              );
            })}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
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
  cellRoom: {
    ...typography.meta,
    color: brand.muted,
    fontSize: 10,
    marginTop: 2,
  },
});
