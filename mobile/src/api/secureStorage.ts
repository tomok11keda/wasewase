/**
 * Token / session material storage.
 * Native: expo-secure-store when available.
 * Web: sessionStorage (tab-scoped) so Expo web smoke keeps login across
 * reloads without pretending to be a production SecureStore equivalent.
 */

import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const memory = new Map<string, string>();
const WEB_PREFIX = 'wase.secure.';

async function canUseSecureStore(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    return await SecureStore.isAvailableAsync();
  } catch {
    return false;
  }
}

function webStore(): Storage | null {
  if (Platform.OS !== 'web') return null;
  try {
    if (typeof sessionStorage === 'undefined') return null;
    return sessionStorage;
  } catch {
    return null;
  }
}

export async function secureSet(key: string, value: string): Promise<void> {
  if (await canUseSecureStore()) {
    await SecureStore.setItemAsync(key, value);
    return;
  }
  const web = webStore();
  if (web) {
    web.setItem(WEB_PREFIX + key, value);
    return;
  }
  memory.set(key, value);
}

export async function secureGet(key: string): Promise<string | null> {
  if (await canUseSecureStore()) {
    return SecureStore.getItemAsync(key);
  }
  const web = webStore();
  if (web) {
    return web.getItem(WEB_PREFIX + key);
  }
  return memory.get(key) ?? null;
}

export async function secureDelete(key: string): Promise<void> {
  if (await canUseSecureStore()) {
    await SecureStore.deleteItemAsync(key);
    return;
  }
  const web = webStore();
  if (web) {
    web.removeItem(WEB_PREFIX + key);
    return;
  }
  memory.delete(key);
}

/** Reserved keys — do not store production secrets in mock mode. */
export const SecureKeys = {
  session: 'wase.auth.session.v1',
  accessToken: 'wase.auth.accessToken',
  refreshToken: 'wase.auth.refreshToken',
  csrfBootstrap: 'wase.auth.csrf',
  /** Last FCM registration token for logout DELETE (not a secret credential). */
  pushFcmToken: 'wase.push.fcmToken',
} as const;
