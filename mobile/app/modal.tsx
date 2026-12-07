import { StatusBar } from 'expo-status-bar';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { brand, spacing, typography } from '@/constants/theme';
import { apiConfig } from '@/src/api/config';

export default function ModalScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>WaseWase 2.0 scaffold</Text>
      <Text style={styles.body}>
        React Native + Expo Router + TanStack Query + FlashList
      </Text>
      <Text style={styles.meta}>authMode: {apiConfig.authMode}</Text>
      <Text style={styles.meta}>
        allowLiveNetwork: {String(apiConfig.allowLiveNetwork)}
      </Text>
      <Text style={styles.meta}>本番ログイン・本番API接続は未実装です。</Text>
      <StatusBar style={Platform.OS === 'ios' ? 'light' : 'auto'} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'flex-start',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.sm,
    backgroundColor: brand.surface,
  },
  title: { ...typography.title, color: brand.wine },
  body: { ...typography.body, color: brand.ink },
  meta: { ...typography.meta, color: brand.muted },
});
