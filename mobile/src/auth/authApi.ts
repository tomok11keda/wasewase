import { apiRequest } from '@/src/api/client';
import type { MePayload, TokenPairResponse } from './types';

export async function loginWithPassword(
  email: string,
  password: string
): Promise<TokenPairResponse> {
  return apiRequest<TokenPairResponse>({
    method: 'POST',
    path: '/api/v1/native/auth/login/',
    body: { email, password },
    skipAuth: true,
  });
}

export async function refreshSession(
  refreshToken: string
): Promise<TokenPairResponse> {
  return apiRequest<TokenPairResponse>({
    method: 'POST',
    path: '/api/v1/native/auth/refresh/',
    body: { refresh_token: refreshToken },
    skipAuth: true,
  });
}

export async function logoutSession(options?: {
  refreshToken?: string;
  revokeAll?: boolean;
}): Promise<void> {
  await apiRequest<{ ok: true }>({
    method: 'POST',
    path: '/api/v1/native/auth/logout/',
    body: {
      refresh_token: options?.refreshToken,
      revoke_all: options?.revokeAll ?? false,
    },
  });
}

export async function fetchMe(): Promise<MePayload> {
  const res = await apiRequest<{ ok: true; me: MePayload }>({
    method: 'GET',
    path: '/api/v1/native/auth/me/',
  });
  return res.me;
}
