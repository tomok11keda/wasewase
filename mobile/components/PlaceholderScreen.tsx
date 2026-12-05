import { StyleSheet, Text, View } from 'react-native';

import { brand, spacing, typography } from '@/constants/theme';

export function PlaceholderScreen({
  title,
  body,
}: {
  title: string;
  body: string;
}) {
  return (
    <View style={styles.root} testID={`placeholder-${title}`}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.body}>{body}</Text>
      <Text style={styles.badge}>Phase 0 · mock / static</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: brand.canvas,
    padding: spacing.xl,
    justifyContent: 'center',
    gap: spacing.md,
  },
  title: { ...typography.title, color: brand.ink },
  body: { ...typography.body, color: brand.muted },
  badge: {
    ...typography.meta,
    color: brand.wine,
    fontWeight: '700',
    marginTop: spacing.sm,
  },
});
