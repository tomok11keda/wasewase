/**
 * DM / inbox wire contracts — aligned with SPA frontend/src/features/dm/api.ts
 * and Django /api/v1/dm/* serializers. Do not invent parallel field names.
 */

export type DmAuthor = {
  id: number | null;
  username: string;
  display_name: string;
  avatar_url: string;
  initial: string;
  is_operator_verified?: boolean | null;
};

export type DmInboxTab = 'all' | 'trade' | 'dm' | 'course';

export type InboxItem = {
  kind:
    | 'dm'
    | 'group'
    | 'group_invite'
    | 'trade'
    | 'course'
    | 'recruiting'
    | 'recruiting_invite';
  room_id: number;
  display_name: string;
  subtitle: string;
  status_label: string;
  thumbnail_url: string;
  unread_count: number;
  is_blocked: boolean;
  updated_at: string;
  latest_body: string;
  latest_sender_name: string;
  latest_sender_is_operator_verified?: boolean | null;
  partner: DmAuthor | null;
  product_id: number | null;
  offering_id?: number | null;
  organization_slug?: string;
  organization_name?: string;
  organization_avatar_url?: string;
  spa_path: string;
};

export type DmInboxPayload = {
  ok: boolean;
  tab: string;
  tab_counts: Record<string, number>;
  message_request_count: number;
  conversations: InboxItem[];
};

export type DmStartResult = {
  ok: boolean;
  room_id: number;
  created: boolean;
  spa_path: string;
};

export type ChatReplyPreview = {
  id: number;
  sender_name: string;
  text_preview: string;
  is_unavailable?: boolean;
  sender_is_operator_verified?: boolean | null;
};

export type ChatMessage = {
  id: number;
  sender_id: number | null;
  sender_name: string;
  sender_initial?: string;
  avatar_url?: string;
  body: string;
  created_at: string;
  is_mine: boolean;
  is_read?: boolean;
  is_system?: boolean;
  is_deleted?: boolean;
  is_removed?: boolean;
  reply_to?: ChatReplyPreview | null;
  message_kind?: 'text' | 'share' | string;
  share?: unknown | null;
  sender_is_operator_verified?: boolean | null;
  /** Client-only: optimistic send not yet reconciled. */
  _pending?: boolean;
  /** Client-only: send failed; show retry. */
  _failed?: boolean;
  /** Client-only: temp key before server id. */
  _tempKey?: string;
};

export type DmRoomDetail = {
  id: number;
  kind: 'dm' | string;
  partner: DmAuthor | null;
  is_blocked: boolean;
  can_send: boolean;
  request_status?: 'active' | 'pending_request' | string;
  message_request?: {
    id: number;
    status: string;
    from_user: DmAuthor | null;
  } | null;
  latest_id: number;
};

export type DmRoomPayload = {
  ok: boolean;
  room: DmRoomDetail;
  messages: ChatMessage[];
  has_more?: boolean;
  next_before?: number | null;
};

export type DmMessagesPage = {
  ok?: boolean;
  messages: ChatMessage[];
  latest_id?: number;
  can_send?: boolean;
  is_blocked?: boolean;
  has_more?: boolean;
  next_before?: number | null;
  read_message_ids?: number[];
};

export type DmSendResult = {
  ok: boolean;
  message: ChatMessage;
};

/** UI segments on native inbox (server tab remains DmInboxTab). */
export type DmInboxSegment = 'all' | 'dm' | 'group' | 'requests';

export type MessageRequestItem = {
  id: number;
  room_id: number;
  status: string;
  from_user: DmAuthor & { department?: string; grade?: string };
  preview: string;
  updated_at: string;
  spa_path: string;
};

export type MessageRequestsPayload = {
  ok: boolean;
  count: number;
  requests: MessageRequestItem[];
};

export type MessageRequestDeclineResult = {
  ok: boolean;
  declined?: boolean;
  spa_path?: string;
};

export type GroupInvitation = {
  id: number;
  status: 'pending' | 'accepted' | 'declined' | string;
  inviter: DmAuthor | null;
  created_at?: string;
};

export type GroupPendingInvite = {
  id: number;
  invitee: DmAuthor | null;
  inviter: DmAuthor | null;
  status: string;
};

export type GroupRoomDetail = {
  id: number;
  kind: 'group' | string;
  name: string;
  members: DmAuthor[];
  member_count: number;
  can_send: boolean;
  membership_status: 'member' | 'pending_invite' | 'none' | string;
  invitation: GroupInvitation | null;
  pending_invites: GroupPendingInvite[];
  latest_id: number;
};

export type GroupRoomPayload = {
  ok: boolean;
  room: GroupRoomDetail;
  messages: ChatMessage[];
  has_more?: boolean;
  next_before?: number | null;
};

export type GroupCandidatesPayload = {
  ok: boolean;
  following: DmAuthor[];
  candidates: DmAuthor[];
};

export type GroupCreateResult = {
  ok: boolean;
  room_id: number;
  spa_path: string;
};

export type GroupInviteResult = {
  ok: boolean;
  invited_count: number;
  invitation_ids?: number[];
};

export type GroupDeclineResult = {
  ok: boolean;
  declined?: boolean;
  spa_path?: string;
};
