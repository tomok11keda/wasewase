import { apiConfig, assertMockOnly } from './config';

export type ApiError = {
  status: number;
  code: string;
  message: string;
};

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(error: ApiError) {
    super(error.message);
    this.name = 'ApiClientError';
    this.status = error.status;
    this.code = error.code;
  }
}

export type RequestOptions = {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  path: string;
  body?: unknown;
  formData?: FormData;
  signal?: AbortSignal;
};

/**
 * Thin HTTP façade. Phase 0 refuses live calls.
 * Future: attach Authorization / CSRF + cookie jar here — never copy SPA
 * document.cookie assumptions into native blindly.
 */
export async function apiRequest<T>(options: RequestOptions): Promise<T> {
  assertMockOnly();
  void options;
  void apiConfig;
  throw new ApiClientError({
    status: 503,
    code: 'mock_only',
    message:
      'Phase 0 scaffold uses mock repositories only. Live Django calls are blocked.',
  });
}

export function buildUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  if (normalized.startsWith('/api/')) {
    return `${apiConfig.apiBaseUrl}${normalized}`;
  }
  return `${apiConfig.apiBaseUrl}${apiConfig.apiPrefix}${normalized}`;
}
