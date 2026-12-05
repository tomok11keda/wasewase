/**
 * Flea market API — `GET /api/v1/flea/`, `GET /api/v1/flea/products/<pk>/`.
 */

import { apiRequest } from '@/src/api/client';
import { apiConfig } from '@/src/api/config';
import {
  mockFleaList,
  mockFleaProduct,
  type FleaListResponse,
  type FleaProductDetail,
} from '@/src/mocks/studentLife';

function useMock(): boolean {
  return apiConfig.useNativeAuthMock || !apiConfig.allowLiveNetwork;
}

export type { FleaListResponse, FleaProductDetail };

export async function fetchFleaList(
  params: { q?: string; feed?: string } = {},
  options?: { signal?: AbortSignal }
): Promise<FleaListResponse> {
  if (useMock()) {
    return mockFleaList(params.q ?? '');
  }

  const qs = new URLSearchParams();
  if (params.q) qs.set('q', params.q);
  if (params.feed) qs.set('feed', params.feed);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiRequest<FleaListResponse>({
    method: 'GET',
    path: `/api/v1/flea/${suffix}`,
    signal: options?.signal,
  });
}

export async function fetchFleaProduct(
  pk: number,
  options?: { signal?: AbortSignal }
): Promise<{ ok: true; product: FleaProductDetail }> {
  if (useMock()) {
    return mockFleaProduct(pk);
  }
  return apiRequest<{ ok: true; product: FleaProductDetail }>({
    method: 'GET',
    path: `/api/v1/flea/products/${pk}/`,
    signal: options?.signal,
  });
}
