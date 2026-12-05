/**
 * Central TanStack Query keys — user-scoped to isolate cache on account switch.
 */

export const queryKeys = {
  homeTimeline: (userId: number | null, feed: string = 'all') =>
    ['home-timeline', feed, userId] as const,
  postDetail: (postId: number, userId: number | null) =>
    ['timeline-post', postId, userId] as const,
  profile: (profileId: number, userId: number | null) =>
    ['profile', profileId, userId] as const,
  profilePosts: (profileId: number, userId: number | null) =>
    ['profile-posts', profileId, userId] as const,
  meProfile: (userId: number | null) => ['me-profile', userId] as const,
};
