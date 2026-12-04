import { StyleSheet, View } from 'react-native';

import { brand, radii, spacing } from '@/constants/theme';

function Bone({ style }: { style?: object }) {
  return <View style={[styles.bone, style]} />;
}

export function FeedSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <View accessibilityLabel="タイムライン読み込み中">
      {Array.from({ length: rows }).map((_, i) => (
        <View key={i} style={styles.row}>
          <Bone style={styles.avatar} />
          <View style={styles.col}>
            <Bone style={styles.lineShort} />
            <Bone style={styles.line} />
            <Bone style={styles.line} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: brand.border,
    backgroundColor: brand.surface,
  },
  col: { flex: 1, gap: spacing.sm, paddingTop: 4 },
  bone: { backgroundColor: brand.wineSoft, borderRadius: radii.sm },
  avatar: { width: 40, height: 40, borderRadius: radii.pill },
  line: { height: 12, width: '100%' },
  lineShort: { height: 12, width: '40%' },
});
