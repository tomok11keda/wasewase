import { StyleSheet, Text, View } from 'react-native';

import { brand, radii, spacing, typography } from '@/constants/theme';
import type { MockDiscoverService } from '@/src/mocks/types';

export function ServicePromoCard({ item }: { item: MockDiscoverService }) {
  return (
    <View style={styles.card} testID={`discover-service-${item.id}`}>
      <View style={styles.chrome}>
        <Text style={styles.badge}>{item.badge}</Text>
        <Text style={styles.sponsor}>{item.sponsorName}</Text>
      </View>
      <Text style={styles.title}>{item.title}</Text>
      <Text style={styles.desc}>{item.description}</Text>
      <View style={styles.cta}>
        <Text style={styles.ctaText}>詳しく見る</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: brand.wineSoft,
    borderWidth: 1,
    borderColor: 'rgba(137, 30, 43, 0.14)',
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  chrome: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  badge: {
    ...typography.badge,
    color: brand.wine,
    backgroundColor: 'rgba(137, 30, 43, 0.1)',
    overflow: 'hidden',
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radii.pill,
  },
  sponsor: { ...typography.meta, color: brand.muted, fontWeight: '600' },
  title: { ...typography.section, color: brand.ink },
  desc: { ...typography.body, fontSize: 13, color: brand.muted },
  cta: {
    alignSelf: 'flex-start',
    marginTop: spacing.sm,
    backgroundColor: brand.wine,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  ctaText: { color: '#fff', fontWeight: '700', fontSize: 14 },
});
