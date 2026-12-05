/**
 * Native secure storage seam for future auth tokens / session material.
 * Phase 0 does not persist credentials. expo-secure-store is wired so the
 * architecture is ready without enabling live login.
 */

import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const memory = new Map<string, string>();

async function canUseSecureStore(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    return await SecureStore.isAvailableAsync();
  } catch {
    return false;
  }
}

export async function secureSet(key: string, value: string): Promise<void> {
  if (await canUseSecureStore()) {
    await SecureStore.setItemAsync(key, value);
    return;
  }
  memory.set(key, value);
}

export async function secureGet(key: string): Promise<string | null> {
  if (await canUseSecureStore()) {
    return SecureStore.getItemAsync(key);
  }
  return memory.get(key) ?? null;
}

export async function secureDelete(key: string): Promise<void> {
  if (await canUseSecureStore()) {
    await SecureStore.deleteItemAsync(key);
    return;
  }
  memory.delete(key);
}

/** Reserved keys for later phases — do not store production secrets in mock mode. */
export const SecureKeys = {
  accessToken: 'wase.auth.accessToken',
  refreshToken: 'wase.auth.refreshToken',
  csrfBootstrap: 'wase.auth.csrf',
} as const;
