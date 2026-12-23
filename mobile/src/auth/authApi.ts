import { apiRequest } from '@/src/api/client';
import type { MePayload, TokenPairResponse, ProfileAction, ProfileTransitionResponse } from './types';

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

export async function signup(input: {
  email: string;
  password1: string;
  password2: string;
  accept_terms: boolean;
}): Promise<{
  ok: true;
  pending_token: string;
  masked_email: string;
  message: string;
}> {
  return apiRequest({
    method: 'POST',
    path: '/api/v1/native/auth/signup/',
    body: input,
    skipAuth: true,
  });
}

export async function verifySignup(input: {
  pending_token: string;
  code: string;
}): Promise<TokenPairResponse> {
  return apiRequest({
    method: 'POST',
    path: '/api/v1/native/auth/verify/',
    body: input,
    skipAuth: true,
  });
}

export async function resendSignupOtp(pending_token: string): Promise<{
  ok: true;
  pending_token: string;
  masked_email: string;
}> {
  return apiRequest({
    method: 'POST',
    path: '/api/v1/native/auth/verify/resend/',
    body: { pending_token },
    skipAuth: true,
  });
}

export async function requestPasswordReset(email: string): Promise<{
  ok: true;
  reset_token: string;
  masked_email: string;
}> {
  return apiRequest({
    method: 'POST',
    path: '/api/v1/native/auth/password-reset/',
    body: { email },
    skipAuth: true,
  });
}

export async function verifyPasswordReset(input: {
  reset_token: string;
  code: string;
}): Promise<{ ok: true; reset_verified_token: string }> {
  return apiRequest({
    method: 'POST',
    path: '/api/v1/native/auth/password-reset/verify/',
    body: input,
    skipAuth: true,
  });
}

export async function setPasswordAfterReset(input: {
  reset_verified_token: string;
  password1: string;
  password2: string;
}): Promise<{ ok: true; message: string }> {
  return apiRequest({
    method: 'POST',
    path: '/api/v1/native/auth/password-reset/set/',
    body: input,
    skipAuth: true,
  });
}

/** Prefer AuthProvider.changeProfile; refresh must belong to the active user. */
export async function switchLinkedProfile(input: {
  userId: number;
  refreshToken: string;
}): Promise<TokenPairResponse> {
  const result = await transitionProfile(
    { type: 'switch', userId: input.userId },
    input.refreshToken,
  );
  if (!('access_token' in result)) {
    throw new Error('プロフィール切替に失敗しました。');
  }
  return result;
}

export async function transitionProfile(
  action: ProfileAction, refreshToken: string, pushToken?: string | null
): Promise<ProfileTransitionResponse> {
  const path = action.type === 'switch'
    ? '/api/v1/native/auth/switch-profile/'
    : `/api/v1/native/auth/profiles/${action.type}/`;
  return apiRequest({
    method: 'POST', path,
    body: {
      refresh_token: refreshToken,
      ...(pushToken ? { push_token: pushToken } : {}),
      ...(action.type === 'create'
        ? { username: action.username, display_name: action.displayName }
        : { user_id: action.userId }),
      ...('confirmation' in action ? { confirmation: action.confirmation } : {}),
    },
    // Preflight fetchMe refreshes first. Never retry a mutation with stale refresh
    // material, nor replay a destructive request after an ambiguous response.
    _retried: true,
  });
}
