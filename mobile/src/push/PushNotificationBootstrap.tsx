import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import { useAuth } from '@/src/auth/AuthProvider';
import { hrefFromNotificationData } from '@/src/push/notificationRouting';
import { syncPushOwnershipForUser } from '@/src/push/pushOwnership';
import { attachTokenRefreshListener } from '@/src/push/pushRegistration';

function openFromData(data: Record<string, unknown> | undefined) {
  const href = hrefFromNotificationData(data);
  try {
    router.push(href as never);
  } catch {
    router.replace('/(tabs)' as never);
  }
}

/**
 * Wires notification tap → Expo Router and rebinds FCM when the active
 * profile id changes (SPA NativePushSessionSync parity). Capacitor path
 * is untouched (separate binary / Bundle ID).
 */
export function PushNotificationBootstrap() {
  const { status, me } = useAuth();
  const userId =
    status === 'authenticated' && me?.user?.id != null ? me.user.id : null;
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
    void syncPushOwnershipForUser(userId);
  }, [userId]);

  return null;
}
