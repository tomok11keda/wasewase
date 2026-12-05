import { SecureKeys, secureDelete, secureGet, secureSet } from '@/src/api/secureStorage';

export type StoredTokens = {
  accessToken: string;
  refreshToken: string;
};

export async function loadTokens(): Promise<StoredTokens | null> {
  const accessToken = await secureGet(SecureKeys.accessToken);
  const refreshToken = await secureGet(SecureKeys.refreshToken);
  if (!accessToken || !refreshToken) {
    return null;
  }
  return { accessToken, refreshToken };
}

export async function saveTokens(tokens: StoredTokens): Promise<void> {
  await secureSet(SecureKeys.accessToken, tokens.accessToken);
  await secureSet(SecureKeys.refreshToken, tokens.refreshToken);
}

export async function clearTokens(): Promise<void> {
  await secureDelete(SecureKeys.accessToken);
  await secureDelete(SecureKeys.refreshToken);
}
