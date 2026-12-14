/**
 * Development-only overlay. Never shows in production channel builds.
 * Does not invent FPS/timings — only counters available in JS.
 */

import Constants from 'expo-constants';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { brand, spacing, typography } from '@/constants/theme';
import { apiConfig } from '@/src/api/config';
import { getLastRegisteredPushToken } from '@/src/push/pushRegistration';

type Props = {
  requestCount?: number;
  postCount?: number;
  authStatus?: string;
};

function tokenPrefix(token: string | null): string {
  if (!token) return 'none';
  if (token.length <= 12) return '***';
  return `${token.slice(0, 8)}…`;
}

function isDevOverlayEnabled(): boolean {
  const extra = Constants.expoConfig?.extra as
    | { isDevChannel?: boolean; channel?: string }
    | undefined;
  if (extra?.isDevChannel === false) return false;
  if (process.env.EXPO_PUBLIC_CHANNEL === 'production') return false;
  if (process.env.EXPO_PUBLIC_SHOW_DEV_DIAGNOSTICS === '0') return false;
  return (
    __DEV__ ||
    process.env.EXPO_PUBLIC_SHOW_DEV_DIAGNOSTICS === '1' ||
    extra?.isDevChannel === true
  );
}

export function DevDiagnostics({
  requestCount = 0,
  postCount = 0,
  authStatus = 'n/a',
}: Props) {
  const [open, setOpen] = useState(false);
  const [mountedAt] = useState(() => Date.now());
  const [now, setNow] = useState(Date.now());
  const [pushPrefix, setPushPrefix] = useState('none');

  useEffect(() => {
    if (!open) return;
    const tick = () => {
      setNow(Date.now());
      setPushPrefix(tokenPrefix(getLastRegisteredPushToken()));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [open]);

  if (!isDevOverlayEnabled()) return null;

  const uptimeSec = Math.max(0, Math.floor((now - mountedAt) / 1000));

  return (
    <View pointerEvents="box-none" style={styles.wrap}>
      <Pressable
        onPress={() => setOpen((v) => !v)}
        style={styles.tab}
        accessibilityLabel="開発診断"
      >
        <Text style={styles.tabText}>{open ? '診断×' : '診断'}</Text>
      </Pressable>
      {open ? (
        <View style={styles.panel}>
          <Text style={styles.line}>
            variant={apiConfig.releaseVariant} bundle={apiConfig.bundleIdentifier}
          </Text>
          <Text style={styles.line}>api: {apiConfig.apiBaseUrl}</Text>
          <Text style={styles.line}>
            live={String(apiConfig.allowLiveNetwork)} mock=
            {String(apiConfig.useNativeAuthMock)}
          </Text>
          <Text style={styles.line}>auth: {authStatus}</Text>
          <Text style={styles.line}>pushFcmPrefix: {pushPrefix}</Text>
          <Text style={styles.line}>
            feed posts={postCount} netReq={requestCount}
          </Text>
          <Text style={styles.line}>overlay uptime={uptimeSec}s</Text>
          <Text style={styles.note}>
            ※ FPS/初回描画msは実機 Instruments で計測（ここでは未計測）
          </Text>
          <Text style={styles.note}>
            ※ push は先頭8文字のみ（全文は出さない）
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    right: spacing.sm,
    bottom: 96,
    zIndex: 50,
    alignItems: 'flex-end',
  },
  tab: {
    backgroundColor: brand.wine,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: 8,
  },
  tabText: { ...typography.meta, color: '#fff', fontWeight: '700' },
  panel: {
    marginTop: spacing.xs,
    backgroundColor: 'rgba(15,20,25,0.92)',
    padding: spacing.md,
    borderRadius: 10,
    maxWidth: 280,
    gap: 4,
  },
  line: { ...typography.meta, color: '#F5F7F8' },
  note: { ...typography.meta, color: '#E8A0AA', marginTop: spacing.xs },
});
