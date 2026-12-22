/**
 * FCM device token register/unregister — POST/DELETE /api/push-token/
 * Does not send pushes; registration only. Live local/test only.
 */

import { apiConfig } from '@/src/api/config';
import { apiRequest } from '@/src/api/client';

const MOCK_TOKENS = new Set<string>();

function useMock(): boolean {
  return apiConfig.useNativeAuthMock || !apiConfig.allowLiveNetwork;
}

export async function registerPushToken(
  token: string,
  platform: 'ios' | 'android' = 'ios',
  signal?: AbortSignal,
): Promise<{ ok: boolean; platform: string }> {
  if (useMock()) {
    MOCK_TOKENS.add(token);
    return { ok: true, platform };
  }
  return apiRequest<{ ok: boolean; platform: string; updated_at?: string }>({
    method: 'POST',
    path: '/api/push-token/',
    body: { token, platform },
    signal,
  });
}

export async function unregisterPushToken(
  token: string,
  options?: { signal?: AbortSignal }
): Promise<{
  ok: boolean;
  removed: boolean;
}> {
  if (useMock()) {
    const removed = MOCK_TOKENS.delete(token);
    return { ok: true, removed };
  }
  return apiRequest<{ ok: boolean; removed: boolean }>({
    method: 'DELETE',
    path: '/api/push-token/',
    body: { token },
    signal: options?.signal,
  });
}
