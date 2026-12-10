import { ApiClientError } from '@/src/api/client';
import type { StoredTokens } from './tokenStore';
import type { ProfileTransitionResponse } from './types';

export function createAuthGate() {
  let busy = false;
  return {
    async run<T>(operation: () => Promise<T>): Promise<T> {
      if (busy) throw new Error('認証処理中です。完了を待ってください。');
      busy = true;
      try { return await operation(); } finally { busy = false; }
    },
  };
}

/** Tested separately from React; publish only after durable token commit. */
export async function commitProfileTransition(deps: {
  previous: StoredTokens;
  begin: () => Promise<void>;
  request: () => Promise<ProfileTransitionResponse>;
  save: (tokens: StoredTokens) => Promise<void>;
  clear: () => Promise<void>;
  signedOut: () => void;
  publish: (result: ProfileTransitionResponse) => void;
}): Promise<void> {
  await deps.begin(); // Failure here leaves the existing session untouched.
  let responseReceived = false;
  try {
    const result = await deps.request();
    responseReceived = true;
    if ('access_token' in result) {
      await deps.save({ accessToken: result.access_token, refreshToken: result.refresh_token });
    } else {
      await deps.clear();
    }
    deps.publish(result);
  } catch (error) {
    if (!responseReceived && error instanceof ApiClientError &&
        error.status >= 400 && error.status < 500 && error.status !== 401) {
      // Definitive server rejection: its atomic transaction did not commit.
      try { await deps.save(deps.previous); } catch {
        deps.signedOut();
      }
    } else {
      // Unknown outcome, invalid session, or storage failure: fail closed.
      // The durable transition marker also protects a subsequent restart.
      try { await deps.clear(); } finally { deps.signedOut(); }
    }
    throw error;
  }
}
