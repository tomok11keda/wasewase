/**
 * Push registration for RN Dev Client against existing Django `/api/push-token/`.
 *
 * Transport contract (do not invent APIs):
 * - POST/DELETE `/api/push-token/` with `{ token, platform }` — same as Capacitor
 * - Backend stores FCM tokens only; rejects raw APNs hex (`apns_token_not_supported`)
 * - Django sends via firebase-admin FCM — Expo Push tokens must not be registered
 *
 * Token acquisition (see fcmToken.ts):
 * 1. @react-native-firebase/messaging getToken() when Google Services are in the binary
 * 2. expo-notifications getDevicePushTokenAsync() fallback (Android FCM / iOS APNs)
 */

import { Platform } from 'react-native';

import { apiConfig } from '@/src/api/config';
import { ApiClientError } from '@/src/api/client';
import { registerPushToken, unregisterPushToken } from '@/src/api/pushToken';
import {
  SecureKeys,
  secureDelete,
  secureGet,
  secureSet,
} from '@/src/api/secureStorage';
import {
  resolveFcmRegistrationToken,
  subscribeFcmTokenRefresh,
} from '@/src/push/fcmToken';
import { isRegisterableFcmToken } from '@/src/push/tokenValidation';

export type PushRegistrationResult =
  | { status: 'unavailable'; reason: string }
  | { status: 'skipped'; reason: string }
  | { status: 'registered'; token: string }
  | { status: 'unregistered' }
  | { status: 'error'; message: string };

let lastToken: string | null = null;
let registeredUserId: number | null = null;
let tokenListenerAttached = false;

export function getLastRegisteredPushToken(): string | null {
  return lastToken;
}

async function persistRegisteredToken(token: string): Promise<void> {
  try {
    await secureSet(SecureKeys.pushFcmToken, token);
  } catch {
    // Best-effort; in-memory lastToken still covers same JS session.
  }
}

export async function loadPersistedRegisteredToken(): Promise<string | null> {
  try {
    const raw = (await secureGet(SecureKeys.pushFcmToken))?.trim() || '';
    if (raw && isRegisterableFcmToken(raw)) return raw;
  } catch {
    /* ignore */
  }
  return null;
}

async function clearPersistedRegisteredToken(): Promise<void> {
  try {
    await secureDelete(SecureKeys.pushFcmToken);
  } catch {
    /* ignore */
  }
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

type Registration = { userId: number; signal: AbortSignal; current: () => boolean };

async function postToken(token: string, job: Registration): Promise<PushRegistrationResult> {
  if (!job.current() || job.signal.aborted) return { status: 'skipped', reason: 'superseded' };
  if (registeredUserId === job.userId && lastToken === token) {
    return { status: 'registered', token };
  }
  try {
    await registerPushToken(token, platformForApi(), job.signal);
    if (!job.current() || job.signal.aborted) return { status: 'skipped', reason: 'superseded' };
    registeredUserId = job.userId;
    lastToken = token;
    await persistRegisteredToken(token);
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
 * After login / session restore: ask permission once, fetch FCM token,
 * register with Django.
 */
export async function ensurePushRegistration(job: Registration): Promise<PushRegistrationResult> {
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
  const resolved = await resolveFcmRegistrationToken();
  if (!resolved.ok) {
    return { status: 'skipped', reason: resolved.reason };
  }
  return postToken(resolved.token, job);
}

/**
 * Best-effort unregister. Prefer in-memory / persisted token so logout does not
 * spend the Abort budget on a slow FCM getToken() before DELETE.
 * Prefer calling this *before* native logoutSession (refresh still usable for
 * a one-shot 401 retry) and before clearTokens().
 */
export async function ensurePushUnregister(options?: {
  signal?: AbortSignal;
  token?: string | null;
}): Promise<PushRegistrationResult> {
  if (options?.signal?.aborted) {
    return { status: 'error', message: 'aborted' };
  }
  let token = options?.token ?? lastToken;
  if (!token) {
    token = await loadPersistedRegisteredToken();
  }
  if (!token) {
    if (options?.signal?.aborted) {
      return { status: 'error', message: 'aborted' };
    }
    const resolved = await resolveFcmRegistrationToken();
    if (options?.signal?.aborted) {
      return { status: 'error', message: 'aborted' };
    }
    if (resolved.ok) token = resolved.token;
  }
  if (!token) {
    return { status: 'skipped', reason: 'no_token' };
  }
  if (options?.signal?.aborted) {
    return { status: 'error', message: 'aborted' };
  }
  try {
    await unregisterPushToken(token, { signal: options?.signal });
    if (lastToken === token) lastToken = null;
    await clearPersistedRegisteredToken();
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
 * Re-register when FCM / device push tokens rotate.
 */
export function attachTokenRefreshListener(onRefresh: () => void): void {
  if (tokenListenerAttached || Platform.OS === 'web') return;
  tokenListenerAttached = true;
  void (async () => {
    const onToken = (raw: string) => {
      if (!isRegisterableFcmToken(raw)) return;
      if (!apiConfig.useNativeAuthMock && apiConfig.allowLiveNetwork) {
        onRefresh();
      }
    };

    await subscribeFcmTokenRefresh(onToken);

    const Notifications = await loadNotifications();
    if (!Notifications) return;
    Notifications.addPushTokenListener((device) => {
      const raw =
        typeof device.data === 'string'
          ? device.data.trim()
          : device.data != null
            ? String(device.data).trim()
            : '';
      onToken(raw);
    });
  })().catch(() => { tokenListenerAttached = false; });
}

/**
 * Drop the in-memory "already registered" short-circuit so the next
 * ensurePushRegistration POSTs again (needed when the FCM string is unchanged
 * but the authenticated profile changed).
 */
export function invalidatePushRegistrationCache(): void {
  lastToken = null;
  registeredUserId = null;
}

/** Test helper — reset module state between node:test cases if needed. */
export function __resetPushRegistrationStateForTests(): void {
  invalidatePushRegistrationCache();
  tokenListenerAttached = false;
}
