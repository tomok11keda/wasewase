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

export type FollowState =
  | 'self'
  | 'following'
  | 'requested'
  | 'none'
  | 'blocked';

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
  follow_state: FollowState;
  can_view_content: boolean;
  /** Viewer may open this user's timetable (owner or public+allowed). */
  can_view_timetable: boolean;
  /** Owner's timetable visibility preference (not permission by itself). */
  is_timetable_public: boolean;
  is_blocked: boolean;
  can_send_dm: boolean;
  dm_room_id: number | null;
};

export type FollowToggleResult = {
  is_following: boolean;
  follow_state: FollowState;
  follower_count: number;
  action?: string;
};

/** RN image asset for multipart compose (uri + optional name/type). */
export type ComposeImageAsset = {
  uri: string;
  name?: string | null;
  type?: string | null;
};

export type MeProfileFields = {
  id: number;
  username: string;
  name: string;
  display_name: string;
  bio: string;
  avatar_url: string;
  initial: string;
  department: string;
  grade: string;
  department_grade: string;
};

export type MeProfilePayload = {
  ok: boolean;
  profile: MeProfileFields;
};

/** JSON body for PATCH /api/v1/me/profile/ (SPA field names). */
export type MeProfilePatch = {
  name?: string;
  bio?: string;
  /** Maps to username; SPA sends `user_id`. */
  user_id?: string;
  department?: string;
  grade?: string;
};

export type {
  ChatMessage,
  DmAuthor,
  DmInboxPayload,
  DmInboxSegment,
  DmInboxTab,
  DmMessagesPage,
  DmRoomDetail,
  DmRoomPayload,
  DmSendResult,
  DmStartResult,
  GroupCandidatesPayload,
  GroupCreateResult,
  GroupDeclineResult,
  GroupInvitation,
  GroupInviteResult,
  GroupPendingInvite,
  GroupRoomDetail,
  GroupRoomPayload,
  InboxItem,
  MessageRequestDeclineResult,
  MessageRequestItem,
  MessageRequestsPayload,
} from '@/src/api/dmTypes';

export type {
  NotificationItem,
  NotificationsMarkReadPayload,
  NotificationsPayload,
  NotificationsUnreadPayload,
} from '@/src/api/notificationTypes';
