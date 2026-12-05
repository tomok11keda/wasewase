/**
 * Shared wire contracts for parallel RN workstreams.
 * Keep names aligned with Django serializers / SPA frontend types.
 * Do not invent parallel field names.
 */

export type {
  FeedQuery,
  TimelineAuthor,
  TimelineFeedResponse,
  TimelineOrganization,
  TimelinePost,
} from '@/src/api/timelineTypes';

export type TimelineComment = {
  id: number;
  body: string;
  created_at: string;
  can_delete: boolean;
  author: {
    id: number;
    username: string;
    display_name: string;
    avatar_url: string;
    initial: string;
    is_operator_verified?: boolean | null;
  } | null;
  parent_comment_id: number | null;
  reply_to?: {
    id: number;
    username: string;
    display_name: string;
    is_operator_verified?: boolean;
    is_unavailable?: boolean;
  } | null;
  is_deleted: boolean;
  reply_count: number;
};

export type TimelinePostDetail = import('@/src/api/timelineTypes').TimelinePost & {
  comments?: TimelineComment[];
};

export type LikeToggleResult = {
  liked: boolean;
  like_count: number;
};

export type CommentCreateResult = {
  comment: TimelineComment;
  comment_count: number;
};

export type ProfileUser = {
  id: number;
  username: string;
  display_name: string;
  avatar_url: string;
  initial: string;
  bio: string;
  department: string;
  grade: string;
  department_grade: string;
  is_operator_verified?: boolean | null;
};

export type ProfilePayload = {
  ok: boolean;
  user: ProfileUser;
  stats: {
    post_count: number;
    product_count: number;
    follower_count: number;
    following_count: number;
    left_label: string;
    left_count: number;
  };
  is_own: boolean;
  is_following: boolean;
  is_private: boolean;
  follow_state: 'self' | 'following' | 'requested' | 'none' | 'blocked';
  can_view_content: boolean;
  is_blocked: boolean;
  can_send_dm: boolean;
  dm_room_id: number | null;
};
