import { useQuery } from '@tanstack/react-query';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DiscoverGateCard } from '@/components/DiscoverGateCard';
import { ServicePromoCard } from '@/components/ServicePromoCard';
import { brand, spacing, typography } from '@/constants/theme';
import { fetchMockDiscover } from '@/src/mocks/repositories';

export default function DiscoverScreen() {
  const discoverQuery = useQuery({
    queryKey: ['mock', 'discover'],
    queryFn: fetchMockDiscover,
  });

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>見つける</Text>
        <Text style={styles.lead}>
          匿名コミュニティ・団体・授業・フリマへの入口（モック）
        </Text>

        {discoverQuery.isLoading ? (
          <ActivityIndicator color={brand.wine} style={{ marginTop: 24 }} />
        ) : discoverQuery.isError ? (
          <Text style={styles.error}>モック読み込みに失敗しました</Text>
        ) : (
          <>
            <View style={styles.gateGrid}>
              {(discoverQuery.data?.gates ?? []).map((gate) => (
                <DiscoverGateCard key={gate.id} gate={gate} />
              ))}
            </View>

            <Text style={styles.section}>おすすめサービス</Text>
            <View style={styles.services}>
              {(discoverQuery.data?.services ?? []).map((item) => (
                <ServicePromoCard key={item.id} item={item} />
              ))}
            </View>

            <Text style={styles.note}>
              フリマは将来ここへ統合予定。本番スポンサーAPIは未接続。
            </Text>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: brand.canvas },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.md },
  title: { ...typography.title, color: brand.ink },
  lead: { ...typography.body, color: brand.muted },
  gateGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
    marginTop: spacing.sm,
  },
  section: { ...typography.section, color: brand.ink, marginTop: spacing.md },
  services: { gap: spacing.md },
  note: { ...typography.meta, color: brand.muted, marginTop: spacing.sm },
  error: { ...typography.body, color: brand.danger },
});
