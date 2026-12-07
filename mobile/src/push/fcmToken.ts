/**
 * Obtain an FCM registration token compatible with Django DevicePushToken.
 *
 * Preference order:
 * 1. @react-native-firebase/messaging getToken() — FCM on iOS+Android when
 *    GoogleService-Info / google-services.json are present in the Dev Build
 * 2. expo-notifications getDevicePushTokenAsync() — FCM on Android; APNs on
 *    iOS without Firebase (caller must reject APNs)
 */

import { Platform } from 'react-native';

import { isRegisterableFcmToken } from '@/src/push/tokenValidation';

export type FcmTokenSource = 'rnfirebase' | 'expo-device' | 'none';

export type FcmTokenResult =
  | { ok: true; token: string; source: Exclude<FcmTokenSource, 'none'> }
  | { ok: false; source: FcmTokenSource; reason: string };

async function tryRnFirebaseToken(): Promise<FcmTokenResult> {
  if (Platform.OS === 'web') {
    return { ok: false, source: 'none', reason: 'web' };
  }
  try {
    const {
      getMessaging,
      getToken,
      registerDeviceForRemoteMessages,
      isDeviceRegisteredForRemoteMessages,
    } = await import('@react-native-firebase/messaging');
    const messaging = getMessaging();
    if (
      Platform.OS === 'ios' &&
      !isDeviceRegisteredForRemoteMessages(messaging)
    ) {
      await registerDeviceForRemoteMessages(messaging);
    }
    const token = (await getToken(messaging))?.trim() || '';
    if (!token) {
      return { ok: false, source: 'rnfirebase', reason: 'empty_fcm_token' };
    }
    if (!isRegisterableFcmToken(token)) {
      return {
        ok: false,
        source: 'rnfirebase',
        reason: 'token_not_fcm_compatible',
      };
    }
    return { ok: true, token, source: 'rnfirebase' };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'rnfirebase_unavailable';
    return { ok: false, source: 'rnfirebase', reason: message };
  }
}

async function tryExpoDeviceToken(): Promise<FcmTokenResult> {
  if (Platform.OS === 'web') {
    return { ok: false, source: 'none', reason: 'web' };
  }
  try {
    const Notifications = await import('expo-notifications');
    const device = await Notifications.getDevicePushTokenAsync();
    const raw =
      typeof device.data === 'string'
        ? device.data.trim()
        : device.data != null
          ? String(device.data).trim()
          : '';
    if (!raw) {
      return { ok: false, source: 'expo-device', reason: 'empty_device_token' };
    }
    if (!isRegisterableFcmToken(raw)) {
      return {
        ok: false,
        source: 'expo-device',
        reason:
          Platform.OS === 'ios'
            ? 'apns_token_not_supported'
            : 'token_not_fcm_compatible',
      };
    }
    return { ok: true, token: raw, source: 'expo-device' };
  } catch (err) {
    return {
      ok: false,
      source: 'expo-device',
      reason: err instanceof Error ? err.message : 'device_token_failed',
    };
  }
}

/**
 * Resolve a Django-registerable FCM token.
 */
export async function resolveFcmRegistrationToken(): Promise<FcmTokenResult> {
  const rn = await tryRnFirebaseToken();
  if (rn.ok) return rn;

  const expo = await tryExpoDeviceToken();
  if (expo.ok) return expo;

  if (Platform.OS === 'ios') {
    return {
      ok: false,
      source: 'none',
      reason:
        expo.reason === 'apns_token_not_supported' ||
        /native|RNFB|Firebase|google/i.test(rn.reason)
          ? 'ios_fcm_requires_google_services'
          : expo.reason || rn.reason,
    };
  }
  return {
    ok: false,
    source: 'none',
    reason: expo.reason || rn.reason || 'fcm_token_unavailable',
  };
}

/** Subscribe to FCM token rotations when RNFirebase is available. */
export async function subscribeFcmTokenRefresh(
  onToken: (token: string) => void
): Promise<() => void> {
  if (Platform.OS === 'web') return () => undefined;
  try {
    const { getMessaging, onTokenRefresh } = await import(
      '@react-native-firebase/messaging'
    );
    return onTokenRefresh(getMessaging(), (token: string) => {
      const value = String(token || '').trim();
      if (isRegisterableFcmToken(value)) onToken(value);
    });
  } catch {
    return () => undefined;
  }
}
