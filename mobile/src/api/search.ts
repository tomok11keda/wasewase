/**
 * Global search — SPA-compatible `GET /api/v1/search/?q=&tab=`.
 */

import { apiRequest } from '@/src/api/client';
import { apiConfig } from '@/src/api/config';
import {
  mockSearch,
  type SearchResponse,
  type SearchTab,
} from '@/src/mocks/studentLife';

function useMock(): boolean {
  return apiConfig.useNativeAuthMock || !apiConfig.allowLiveNetwork;
}

export type { SearchResponse, SearchTab };

export async function fetchSearch(
  params: { q?: string; tab?: SearchTab } = {},
  options?: { signal?: AbortSignal }
): Promise<SearchResponse> {
  const q = (params.q ?? '').trim();
  const tab = params.tab ?? 'all';

  if (useMock()) {
    return mockSearch(q, tab);
  }

  const qs = new URLSearchParams();
  if (q) qs.set('q', q);
  if (tab) qs.set('tab', tab);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiRequest<SearchResponse>({
    method: 'GET',
    path: `/api/v1/search/${suffix}`,
    signal: options?.signal,
  });
}
