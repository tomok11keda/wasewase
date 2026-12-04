/**
 * Home timeline API seam for FlashList + TanStack Query.
 * Phase 1.5: Bearer-ready client path; live Django still gated by allowLiveNetwork.
 * While useNativeAuthMock is true, returns a local feed (no production calls).
 */

import { apiConfig } from '@/src/api/config';
import { apiRequest } from '@/src/api/client';
import { fetchMockHomeFeed } from '@/src/mocks/repositories';
import type { MockFeedPost } from '@/src/mocks/types';

export type TimelineListResponse = {
  posts: MockFeedPost[];
  next_offset?: number | null;
  feed?: string;
};

export async function fetchHomeTimeline(options?: {
  offset?: number;
  feed?: string;
  signal?: AbortSignal;
}): Promise<TimelineListResponse> {
  if (apiConfig.useNativeAuthMock || !apiConfig.allowLiveNetwork) {
    const posts = await fetchMockHomeFeed();
    return { posts, next_offset: null, feed: options?.feed ?? 'all' };
  }

  const params = new URLSearchParams();
  if (options?.offset != null) params.set('offset', String(options.offset));
  if (options?.feed) params.set('feed', options.feed);
  const qs = params.toString();
  const path = qs ? `/api/v1/timeline/?${qs}` : '/api/v1/timeline/';
  // apiRequest attaches Bearer when tokens are in SecureStore / memory.
  return apiRequest<TimelineListResponse>({
    method: 'GET',
    path,
    signal: options?.signal,
  });
}
