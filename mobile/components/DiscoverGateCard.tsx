import { StyleSheet, Text, View } from 'react-native';

import { brand, radii, spacing, typography } from '@/constants/theme';
import type { MockDiscoverGate } from '@/src/mocks/types';

export function DiscoverGateCard({ gate }: { gate: MockDiscoverGate }) {
  return (
    <View style={styles.card} testID={`discover-gate-${gate.id}`}>
      <Text style={styles.title}>{gate.title}</Text>
      <Text style={styles.hint}>{gate.hint}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    minWidth: '46%',
    backgroundColor: brand.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: brand.border,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  title: { ...typography.section, fontSize: 15, color: brand.ink },
  hint: { ...typography.meta, color: brand.muted, marginTop: spacing.xs },
});
