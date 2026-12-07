/**
 * Push registration for RN Dev Client against existing Django `/api/push-token/`.
 *
 * Transport contract (do not invent APIs):
 * - POST/DELETE `/api/push-token/` with `{ token, platform }` — same as Capacitor
 * - Backend stores FCM tokens only; rejects raw APNs hex (`apns_token_not_supported`)
 * - Django sends via firebase-admin FCM — Expo Push tokens must not be registered
 *
 * iOS without Firebase native SDK yields APNs device tokens from
 * `getDevicePushTokenAsync()`; we skip backend registration in that case and
 * document GoogleService-Info + rebuild for FCM on `com.wasewase.app.rn`.
 */

import { Platform } from 'react-native';

import { apiConfig } from '@/src/api/config';
import { ApiClientError } from '@/src/api/client';
import { registerPushToken, unregisterPushToken } from '@/src/api/pushToken';
import { isRegisterableFcmToken, isLikelyApnsDeviceToken } from '@/src/push/tokenValidation';

export type PushRegistrationResult =
  | { status: 'unavailable'; reason: string }
  | { status: 'skipped'; reason: string }
  | { status: 'registered'; token: string }
  | { status: 'unregistered' }
  | { status: 'error'; message: string };

let lastToken: string | null = null;
let registerInFlight: Promise<PushRegistrationResult> | null = null;
let tokenListenerAttached = false;

export function getLastRegisteredPushToken(): string | null {
  return lastToken;
}

function platformForApi(): 'ios' | 'android' {
  return Platform.OS === 'android' ? 'android' : 'ios';
}

async function loadNotifications(): Promise<typeof import('expo-notifications') | null> {
  if (Platform.OS === 'web') return null;
  try {
    return await import('expo-notifications');
  } catch {
    return null;
  }
}

async function ensureAndroidChannel(
  Notifications: typeof import('expo-notifications')
): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('default', {
    name: 'default',
    importance: Notifications.AndroidImportance.DEFAULT,
  });
}

async function requestPermissionIfNeeded(
  Notifications: typeof import('expo-notifications')
): Promise<'granted' | 'denied' | 'undetermined'> {
  const current = await Notifications.getPermissionsAsync();
  if (
    current.granted ||
    current.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL
  ) {
    return 'granted';
  }
  if (!current.canAskAgain && current.status === 'denied') {
    return 'denied';
  }
  const next = await Notifications.requestPermissionsAsync({
    ios: {
      allowAlert: true,
      allowBadge: true,
      allowSound: true,
    },
  });
  if (
    next.granted ||
    next.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL
  ) {
    return 'granted';
  }
  return next.status === 'denied' ? 'denied' : 'undetermined';
}

async function fetchNativeDeviceToken(
  Notifications: typeof import('expo-notifications')
): Promise<{ token: string; type: string } | { error: string }> {
  try {
    const device = await Notifications.getDevicePushTokenAsync();
    const raw =
      typeof device.data === 'string'
        ? device.data
        : device.data != null
          ? String(device.data)
          : '';
    if (!raw.trim()) return { error: 'empty_device_token' };
    return { token: raw.trim(), type: String(device.type || Platform.OS) };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : 'device_token_failed',
    };
  }
}

async function postToken(token: string): Promise<PushRegistrationResult> {
  if (lastToken === token) {
    return { status: 'registered', token };
  }
  try {
    await registerPushToken(token, platformForApi());
    lastToken = token;
    return { status: 'registered', token };
  } catch (err) {
    if (err instanceof ApiClientError) {
      if (err.code === 'apns_token_not_supported' || err.status === 400) {
        return { status: 'skipped', reason: 'apns_token_not_supported' };
      }
      if (err.status === 401) {
        return { status: 'error', message: 'unauthorized' };
      }
      if (err.code === 'network_error') {
        return { status: 'error', message: 'network_error' };
      }
      return { status: 'error', message: err.code || err.message };
    }
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'register_failed',
    };
  }
}

/**
 * After login / session restore: ask permission once, fetch device token,
 * register with Django when the token is FCM-shaped.
 */
export async function ensurePushRegistration(): Promise<PushRegistrationResult> {
  if (registerInFlight) return registerInFlight;
  registerInFlight = (async () => {
    if (Platform.OS === 'web') {
      return { status: 'skipped', reason: 'web' };
    }
    if (apiConfig.useNativeAuthMock) {
      return { status: 'skipped', reason: 'auth_mock' };
    }
    if (!apiConfig.allowLiveNetwork) {
      return { status: 'skipped', reason: 'live_network_off' };
    }

    const Notifications = await loadNotifications();
    if (!Notifications) {
      return {
        status: 'unavailable',
        reason: 'expo-notifications_unavailable',
      };
    }

    await ensureAndroidChannel(Notifications);
    const permission = await requestPermissionIfNeeded(Notifications);
    if (permission === 'denied') {
      return { status: 'skipped', reason: 'permission_denied' };
    }
    if (permission !== 'granted') {
      return { status: 'skipped', reason: 'permission_undetermined' };
    }

    const fetched = await fetchNativeDeviceToken(Notifications);
    if ('error' in fetched) {
      return { status: 'error', message: fetched.error };
    }

    if (isLikelyApnsDeviceToken(fetched.token)) {
      // Do not POST — Django rejects and FCM cannot address raw APNs.
      return { status: 'skipped', reason: 'apns_token_not_supported' };
    }
    if (!isRegisterableFcmToken(fetched.token)) {
      return { status: 'skipped', reason: 'token_not_fcm_compatible' };
    }

    attachTokenRefreshListener();
    return postToken(fetched.token);
  })();

  try {
    return await registerInFlight;
  } finally {
    registerInFlight = null;
  }
}

/**
 * Best-effort unregister. Uses last in-process token, or tries current device token.
 */
export async function ensurePushUnregister(): Promise<PushRegistrationResult> {
  let token = lastToken;
  if (!token) {
    const Notifications = await loadNotifications();
    if (Notifications) {
      const fetched = await fetchNativeDeviceToken(Notifications);
      if ('token' in fetched && isRegisterableFcmToken(fetched.token)) {
        token = fetched.token;
      }
    }
  }
  if (!token) {
    return { status: 'skipped', reason: 'no_token' };
  }
  try {
    await unregisterPushToken(token);
    if (lastToken === token) lastToken = null;
    return { status: 'unregistered' };
  } catch (err) {
    if (err instanceof ApiClientError && err.code === 'network_error') {
      return { status: 'error', message: 'network_error' };
    }
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'unregister_failed',
    };
  }
}

/**
 * Re-register when the OS rotates the device push token.
 */
export function attachTokenRefreshListener(): void {
  if (tokenListenerAttached || Platform.OS === 'web') return;
  tokenListenerAttached = true;
  void (async () => {
    const Notifications = await loadNotifications();
    if (!Notifications) return;
    Notifications.addPushTokenListener((device) => {
      const raw =
        typeof device.data === 'string'
          ? device.data.trim()
          : device.data != null
            ? String(device.data).trim()
            : '';
      if (!isRegisterableFcmToken(raw)) return;
      if (!apiConfig.useNativeAuthMock && apiConfig.allowLiveNetwork) {
        void postToken(raw);
      }
    });
  })();
}

/** Test helper — reset module state between node:test cases if needed. */
export function __resetPushRegistrationStateForTests(): void {
  lastToken = null;
  registerInFlight = null;
  tokenListenerAttached = false;
}
