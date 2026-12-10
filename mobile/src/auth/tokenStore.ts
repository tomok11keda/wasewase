import { SecureKeys, secureDelete, secureGet, secureSet } from '@/src/api/secureStorage';

export type StoredTokens = { accessToken: string; refreshToken: string };
type SessionRecord = { version: 1; state: 'active'; tokens: StoredTokens }
  | { version: 1; state: 'transition' | 'signed_out' };

async function write(record: SessionRecord): Promise<void> {
  // One SecureStore write cannot leave the access token of A paired with refresh B.
  await secureSet(SecureKeys.session, JSON.stringify(record));
}

export async function loadTokens(): Promise<StoredTokens | null> {
  const raw = await secureGet(SecureKeys.session);
  if (raw !== null) {
    try {
      const record = JSON.parse(raw) as SessionRecord;
      if (record.version === 1 && record.state === 'active' &&
          typeof record.tokens?.accessToken === 'string' && record.tokens.accessToken &&
          typeof record.tokens?.refreshToken === 'string' && record.tokens.refreshToken) {
        return record.tokens;
      }
    } catch { /* Corrupt/interrupted sessions require login, never legacy fallback. */ }
    return null;
  }
  // Read existing installations once; retain the old keys until commit succeeds.
  const accessToken = await secureGet(SecureKeys.accessToken);
  const refreshToken = await secureGet(SecureKeys.refreshToken);
  if (!accessToken || !refreshToken) return null;
  const tokens = { accessToken, refreshToken };
  await saveTokens(tokens);
  return tokens;
}

export async function saveTokens(tokens: StoredTokens): Promise<void> {
  await write({ version: 1, state: 'active', tokens });
  await removeLegacyKeys();
}

export async function beginTokenTransition(): Promise<void> {
  // If killed after the server commits but before its response is saved, the
  // next launch requires login instead of restoring a possibly revoked profile.
  await write({ version: 1, state: 'transition' });
}

async function removeLegacyKeys(): Promise<void> {
  // Canonical record/tombstone takes precedence even if legacy cleanup fails.
  await Promise.allSettled([
    secureDelete(SecureKeys.accessToken), secureDelete(SecureKeys.refreshToken),
  ]);
}

export async function clearTokens(): Promise<void> {
  await write({ version: 1, state: 'signed_out' });
  await removeLegacyKeys();
}
