import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import { useAuth } from '@/src/auth/AuthProvider';
import { hrefFromNotificationData } from '@/src/push/notificationRouting';
import {
  attachTokenRefreshListener,
  ensurePushRegistration,
} from '@/src/push/pushRegistration';

function openFromData(data: Record<string, unknown> | undefined) {
  const href = hrefFromNotificationData(data);
  try {
    router.push(href as never);
  } catch {
    router.replace('/(tabs)' as never);
  }
}

/**
 * Wires notification tap → Expo Router and re-runs registration after auth.
 * Capacitor FCM path is untouched (separate binary / Bundle ID).
 */
export function PushNotificationBootstrap() {
  const { status } = useAuth();
  const handledColdStart = useRef(false);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    let remove: (() => void) | undefined;
    let cancelled = false;

    void (async () => {
      const Notifications = await import('expo-notifications');
      if (cancelled) return;

      Notifications.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowBanner: true,
          shouldShowList: true,
          shouldPlaySound: true,
          shouldSetBadge: true,
        }),
      });

      const sub = Notifications.addNotificationResponseReceivedListener(
        (response) => {
          const data = response.notification.request.content.data as
            | Record<string, unknown>
            | undefined;
          openFromData(data);
        }
      );
      remove = () => sub.remove();

      if (!handledColdStart.current) {
        handledColdStart.current = true;
        const last = await Notifications.getLastNotificationResponseAsync();
        if (last) {
          const data = last.notification.request.content.data as
            | Record<string, unknown>
            | undefined;
          openFromData(data);
        }
      }

      attachTokenRefreshListener();
    })();

    return () => {
      cancelled = true;
      remove?.();
    };
  }, []);

  useEffect(() => {
    if (status !== 'authenticated') return;
    void ensurePushRegistration();
  }, [status]);

  return null;
}
