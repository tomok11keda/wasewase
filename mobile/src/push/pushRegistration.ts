/**
 * Push registration seam for Dev Build / cutover.
 *
 * expo-notifications is intentionally NOT a dependency yet (see app.config.ts
 * and docs/RN_RELEASE_GAP.md P0-3). After login, call ensurePushRegistration —
 * until the native module is added + EAS Development Build rebuilt, this
 * returns `unavailable` without touching Capacitor production push.
 */

import { apiConfig } from '@/src/api/config';
import { unregisterPushToken } from '@/src/api/pushToken';

export type PushRegistrationResult =
  | { status: 'unavailable'; reason: string }
  | { status: 'skipped'; reason: string }
  | { status: 'registered'; token: string }
  | { status: 'unregistered' }
  | { status: 'error'; message: string };

let lastToken: string | null = null;

export function getLastRegisteredPushToken(): string | null {
  return lastToken;
}

/**
 * Obtain Expo/APNs token and POST /api/push-token/.
 * Safe no-op while expo-notifications is absent (no Metro resolve of that package).
 */
export async function ensurePushRegistration(): Promise<PushRegistrationResult> {
  if (apiConfig.useNativeAuthMock) {
    return { status: 'skipped', reason: 'auth_mock' };
  }
  if (!apiConfig.allowLiveNetwork) {
    return { status: 'skipped', reason: 'live_network_off' };
  }
  return {
    status: 'unavailable',
    reason: 'expo-notifications_not_installed',
  };
}

/**
 * Best-effort unregister. No-ops when no token was registered in-process.
 */
export async function ensurePushUnregister(): Promise<PushRegistrationResult> {
  if (!lastToken) {
    return { status: 'skipped', reason: 'no_token' };
  }
  try {
    await unregisterPushToken(lastToken);
    lastToken = null;
    return { status: 'unregistered' };
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'unregister_failed',
    };
  }
}
