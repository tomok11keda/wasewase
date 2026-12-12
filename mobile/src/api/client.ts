import { apiConfig, assertLiveNetworkAllowed } from './config';
import { handleLocalNativeAuth } from '@/src/auth/localAuthMock';
import { clearTokens, loadTokens, saveTokens } from '@/src/auth/tokenStore';
import {
  getRequestFenceGeneration,
  getRequestFenceSignal,
  isFenceCurrent,
} from '@/src/api/requestFence';

export type ApiError = {
  status: number;
  code: string;
  message: string;
};

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: Record<string, unknown>;

  constructor(error: ApiError & { details?: Record<string, unknown> }) {
    super(error.message);
    this.name = 'ApiClientError';
    this.status = error.status;
    this.code = error.code;
    this.details = error.details ?? {};
  }
}

export type RequestOptions = {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  path: string;
  body?: unknown;
  formData?: FormData;
  signal?: AbortSignal;
  /** Skip Authorization header (login/refresh). */
  skipAuth?: boolean;
  /** Internal: already attempted refresh once. */
  _retried?: boolean;
  /**
   * Skip profile-switch generation fencing (rare). Profile mutations still
   * bump the fence around publish so ordinary GETs cannot apply as the wrong user.
   */
  bypassFence?: boolean;
};

function mergeAbortSignals(
  primary: AbortSignal,
  secondary?: AbortSignal
): AbortSignal {
  if (!secondary) return primary;
  const anyFn = (
    AbortSignal as typeof AbortSignal & {
      any?: (signals: AbortSignal[]) => AbortSignal;
    }
  ).any;
  if (typeof anyFn === 'function') {
    return anyFn([primary, secondary]);
  }
  const merged = new AbortController();
  const forward = () => {
    try {
      merged.abort();
    } catch {
      /* ignore */
    }
  };
  if (primary.aborted || secondary.aborted) {
    forward();
    return merged.signal;
  }
  primary.addEventListener('abort', forward, { once: true });
  secondary.addEventListener('abort', forward, { once: true });
  return merged.signal;
}

function assertFenceCurrent(startedAt: number, bypass?: boolean): void {
  if (bypass) return;
  if (!isFenceCurrent(startedAt)) {
    throw new ApiClientError({
      status: 0,
      code: 'stale_response',
      message: 'プロフィール切替により応答を破棄しました。',
    });
  }
}

let memoryAccess: string | null = null;
let refreshInFlight: Promise<boolean> | null = null;

export function setMemoryAccessToken(token: string | null): void {
  memoryAccess = token;
}

export function getMemoryAccessToken(): string | null {
  return memoryAccess;
}

export function buildUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  if (normalized.startsWith('/api/')) {
    return `${apiConfig.apiBaseUrl}${normalized}`;
  }
  return `${apiConfig.apiBaseUrl}${apiConfig.apiPrefix}${normalized}`;
}

function normalizePath(path: string): string {
  const withSlash = path.startsWith('/') ? path : `/${path}`;
  return withSlash.endsWith('/') ? withSlash : `${withSlash}/`;
}

async function resolveAccessToken(): Promise<string | null> {
  if (memoryAccess) return memoryAccess;
  const stored = await loadTokens();
  if (stored?.accessToken) {
    memoryAccess = stored.accessToken;
    return memoryAccess;
  }
  return null;
}

async function refreshAccessToken(): Promise<boolean> {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    const stored = await loadTokens();
    if (!stored?.refreshToken) return false;
    try {
      const data = await apiRequest<{
        ok: boolean;
        access_token: string;
        refresh_token: string;
      }>({
        method: 'POST',
        path: '/api/v1/native/auth/refresh/',
        body: { refresh_token: stored.refreshToken },
        skipAuth: true,
        _retried: true,
      });
      if (!data.ok) return false;
      memoryAccess = data.access_token;
      await saveTokens({
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
      });
      return true;
    } catch {
      await clearTokens();
      memoryAccess = null;
      return false;
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

/**
 * HTTP façade for native client.
 * - Native auth may use in-process mock (Phase 1 default).
 * - Other live Django calls stay blocked while allowLiveNetwork=false.
 */
export async function apiRequest<T>(options: RequestOptions): Promise<T> {
  const startedAt = getRequestFenceGeneration();
  const method = options.method ?? 'GET';
  const path = normalizePath(options.path);
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (options.body != null && !options.formData) {
    headers['Content-Type'] = 'application/json';
  }
  if (!options.skipAuth) {
    const token = await resolveAccessToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  if (apiConfig.useNativeAuthMock && path.startsWith('/api/v1/native/auth/')) {
    const result = handleLocalNativeAuth(
      method,
      path,
      (options.body as Record<string, unknown> | undefined) ?? undefined,
      headers.Authorization
    );
    if (!result) {
      throw new ApiClientError({
        status: 404,
        code: 'not_found',
        message: 'Mock auth route missing',
      });
    }
    if (result.status >= 400) {
      const errBody = result.body as {
        error?: string;
        message?: string;
        pending_token?: string;
      };
      throw new ApiClientError({
        status: result.status,
        code: errBody.error ?? 'error',
        message: errBody.message ?? 'Request failed',
        details:
          errBody.pending_token != null
            ? { pending_token: errBody.pending_token }
            : undefined,
      });
    }
    assertFenceCurrent(startedAt, options.bypassFence);
    return result.body as T;
  }

  if (!apiConfig.allowLiveNetwork) {
    throw new ApiClientError({
      status: 503,
      code: 'live_network_disabled',
      message:
        'Live Django calls are blocked. Enable only against a local/test host.',
    });
  }

  const url = buildUrl(path);
  let host = '';
  try {
    host = new URL(url).host;
  } catch {
    host = apiConfig.apiBaseUrl;
  }
  assertLiveNetworkAllowed(host);

  const signal = options.bypassFence
    ? options.signal
    : mergeAbortSignals(getRequestFenceSignal(), options.signal);

  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers,
      // Native JWT requests must not inherit a session cookie from the OS jar.
      // Django deliberately keeps CSRF protection for session-cookie requests.
      credentials: apiConfig.authMode === 'token' ? 'omit' : 'same-origin',
      body: options.formData
        ? options.formData
        : options.body != null
          ? JSON.stringify(options.body)
          : undefined,
      signal,
    });
  } catch (err) {
    assertFenceCurrent(startedAt, options.bypassFence);
    throw new ApiClientError({
      status: 0,
      code: 'network_error',
      message:
        err instanceof Error ? err.message : 'ネットワークに接続できません。',
    });
  }

  assertFenceCurrent(startedAt, options.bypassFence);

  if (response.status === 401 && !options.skipAuth && !options._retried) {
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      return apiRequest<T>({ ...options, _retried: true });
    }
  }

  const text = await response.text();
  // Never log response bodies — may contain tokens.
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  assertFenceCurrent(startedAt, options.bypassFence);

  if (!response.ok) {
    const body = (parsed ?? {}) as { error?: string; message?: string };
    throw new ApiClientError({
      status: response.status,
      code: body.error ?? 'http_error',
      message: body.message ?? `HTTP ${response.status}`,
    });
  }

  return parsed as T;
}
