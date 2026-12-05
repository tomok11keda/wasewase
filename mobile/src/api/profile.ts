/**
 * Profile API — SPA-compatible `GET /api/v1/profile/<pk>/`.
 */

import { apiConfig } from '@/src/api/config';
import { apiRequest } from '@/src/api/client';
import type { ProfilePayload } from '@/src/api/contracts';
import { mockFetchProfile } from '@/src/mocks/interactions';

function useMock(): boolean {
  return apiConfig.useNativeAuthMock || !apiConfig.allowLiveNetwork;
}

export async function fetchProfile(
  profileId: number,
  options?: { signal?: AbortSignal }
): Promise<ProfilePayload> {
  if (useMock()) {
    return mockFetchProfile(profileId);
  }
  return apiRequest<ProfilePayload>({
    method: 'GET',
    path: `/api/v1/profile/${profileId}/`,
    signal: options?.signal,
  });
}
