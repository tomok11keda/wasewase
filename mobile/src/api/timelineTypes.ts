/**
 * Timeline types aligned with SPA `frontend/src/features/timeline/api.ts`.
 * Keep field names wire-compatible with Django `serialize_timeline_post`.
 */

export type TimelineAuthor = {
  id: number;
  username: string;
  display_name: string;
  avatar_url: string;
  initial: string;
  is_operator_verified?: boolean | null;
} | null;

export type TimelineOrganization = {
  id: number;
  name: string;
  slug: string;
  avatar_url: string;
  is_verified: boolean;
};

export type TimelinePost = {
  id: number;
  body: string;
  created_at: string;
  course_name: string;
  professor_name: string;
  faculty: string;
  image_url: string | null;
  like_count: number;
  comment_count: number;
  quote_count: number;
  view_count: number;
  user_has_liked: boolean;
  user_has_bookmarked: boolean;
  can_delete: boolean;
  author: TimelineAuthor;
  actor_type?: 'organization' | string | null;
  organization?: TimelineOrganization | null;
  visibility?: string | null;
};

export type TimelineFeedResponse = {
  posts: TimelinePost[];
  has_more: boolean;
  next_offset: number;
  total_count: number;
  feed: string;
  sort?: 'recommended' | 'latest';
  q: string;
  faculty: string;
  tag: string;
  feed_following_unauthenticated?: boolean;
  ads?: {
    show_infeed: boolean;
    interval: number;
    disabled: boolean;
  };
};

export type FeedQuery = {
  feed?: 'all' | 'following';
  sort?: 'recommended' | 'latest';
  offset?: number;
  q?: string;
};
