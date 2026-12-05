/**
 * Optimistic cache helpers for home feed + post detail.
 */

import type { InfiniteData, QueryClient } from '@tanstack/react-query';

import type { TimelineFeedResponse, TimelinePost } from '@/src/api/timelineTypes';
import { queryKeys } from '@/src/api/queryKeys';

type FeedData = InfiniteData<TimelineFeedResponse, number>;

export function patchPostInHomeCache(
  queryClient: QueryClient,
  userId: number | null,
  postId: number,
  patch: Partial<TimelinePost>
): void {
  queryClient.setQueriesData<FeedData>(
    { queryKey: queryKeys.homeTimeline(userId) },
    (old) => {
      if (!old) return old;
      return {
        ...old,
        pages: old.pages.map((page) => ({
          ...page,
          posts: page.posts.map((p) =>
            p.id === postId ? { ...p, ...patch } : p
          ),
        })),
      };
    }
  );
}
