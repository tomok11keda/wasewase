/**
 * Home timeline API — SPA-compatible `/api/v1/timeline/` with Bearer JWT.
 * Mock mode provides paginated local data for offline/dev without production.
 */

import { apiConfig } from '@/src/api/config';
import { apiRequest } from '@/src/api/client';
import { fetchMockHomeFeed } from '@/src/mocks/repositories';
import {
  getMockCreatedPosts,
  isMockPostDeleted,
} from '@/src/mocks/social';
import type {
  FeedQuery,
  TimelineFeedResponse,
  TimelinePost,
} from '@/src/api/timelineTypes';

const MOCK_PAGE_SIZE = 8;

function mapMockToTimelinePost(
  raw: Awaited<ReturnType<typeof fetchMockHomeFeed>>[number]
): TimelinePost {
  return {
    id: raw.id,
    body: raw.body,
    created_at: new Date().toISOString(),
    course_name: '',
    professor_name: '',
    faculty: '',
    image_url: null,
    like_count: raw.likeCount,
    comment_count: raw.commentCount,
    quote_count: 0,
    view_count: 0,
    user_has_liked: false,
    user_has_bookmarked: false,
    can_delete: false,
    author: {
      id: raw.author.id,
      username: raw.author.handle,
      display_name: raw.author.displayName,
      avatar_url: '',
      initial: raw.author.initial,
      is_operator_verified: false,
    },
  };
}

async function fetchMockTimelinePage(
  query: FeedQuery
): Promise<TimelineFeedResponse> {
  const all = (await fetchMockHomeFeed()).map(mapMockToTimelinePost);
  // Expand mock pages for infinite-scroll testing.
  const expanded: TimelinePost[] = [];
  for (let page = 0; page < 5; page += 1) {
    for (const post of all) {
      const id = post.id + page * 1000;
      if (isMockPostDeleted(id) || isMockPostDeleted(post.id)) continue;
      expanded.push({
        ...post,
        id,
        body: page === 0 ? post.body : `${post.body}（ページ ${page + 1}）`,
      });
    }
  }
  const composed = getMockCreatedPosts();
  const merged = [...composed, ...expanded];
  const offset = query.offset ?? 0;
  const slice = merged.slice(offset, offset + MOCK_PAGE_SIZE);
  const next_offset = offset + slice.length;
  return {
    posts: slice,
    has_more: next_offset < merged.length,
    next_offset,
    total_count: merged.length,
    feed: query.feed ?? 'all',
    sort: query.sort ?? 'recommended',
    q: query.q ?? '',
    faculty: '',
    tag: '',
    ads: { show_infeed: false, interval: 0, disabled: true },
  };
}

function buildFeedPath(query: FeedQuery): string {
  const params = new URLSearchParams();
  if (query.feed) params.set('feed', query.feed);
  if (query.sort) params.set('sort', query.sort);
  if (query.q) params.set('q', query.q);
  if (typeof query.offset === 'number') {
    params.set('offset', String(query.offset));
  }
  const qs = params.toString();
  return qs ? `/api/v1/timeline/?${qs}` : '/api/v1/timeline/';
}

export async function fetchHomeTimeline(
  query: FeedQuery = {},
  options?: { signal?: AbortSignal }
): Promise<TimelineFeedResponse> {
  if (apiConfig.useNativeAuthMock || !apiConfig.allowLiveNetwork) {
    return fetchMockTimelinePage(query);
  }

  const data = await apiRequest<TimelineFeedResponse>({
    method: 'GET',
    path: buildFeedPath(query),
    signal: options?.signal,
  });

  return {
    ...data,
    posts: (data.posts || []).map((post) => ({
      ...post,
      // Normalize nullable author fields for FlashList stability.
      author: post.author
        ? {
            ...post.author,
            display_name: post.author.display_name || post.author.username || 'ユーザー',
            initial:
              post.author.initial ||
              (post.author.display_name || post.author.username || '?').slice(0, 1),
            avatar_url: post.author.avatar_url || '',
          }
        : null,
    })),
  };
}

/** Stable FlashList key; prefers server id. */
export function timelinePostKey(post: TimelinePost): string {
  return String(post.id);
}

/** Deduplicate by id while preserving order (pagination overlap guard). */
export function dedupeTimelinePosts(posts: TimelinePost[]): TimelinePost[] {
  const seen = new Set<number>();
  const out: TimelinePost[] = [];
  for (const post of posts) {
    if (seen.has(post.id)) continue;
    seen.add(post.id);
    out.push(post);
  }
  return out;
}
