/**
 * DM API — SPA-compatible `/api/v1/dm/*` (1:1, groups, message requests).
 */

import { apiConfig } from '@/src/api/config';
import { apiRequest } from '@/src/api/client';
import type {
  DmInboxPayload,
  DmInboxTab,
  DmMessagesPage,
  DmRoomPayload,
  DmSendResult,
  DmStartResult,
  GroupCandidatesPayload,
  GroupCreateResult,
  GroupDeclineResult,
  GroupInviteResult,
  GroupRoomPayload,
  MessageRequestDeclineResult,
  MessageRequestsPayload,
} from '@/src/api/dmTypes';
import {
  mockFetchDmInbox,
  mockFetchDmMessages,
  mockFetchDmRoom,
  mockSendDmMessage,
  mockStartDm,
} from '@/src/mocks/comms';
import {
  mockAcceptGroupInvitation,
  mockAcceptMessageRequest,
  mockCreateGroup,
  mockDeclineGroupInvitation,
  mockDeclineMessageRequest,
  mockFetchGroupCandidates,
  mockFetchGroupMessages,
  mockFetchGroupRoom,
  mockFetchMessageRequests,
  mockInviteToGroup,
  mockSendGroupMessage,
} from '@/src/mocks/groupDm';

function useMock(): boolean {
  return apiConfig.useNativeAuthMock || !apiConfig.allowLiveNetwork;
}

export async function fetchDmInbox(
  tab: DmInboxTab = 'all',
  options?: { signal?: AbortSignal }
): Promise<DmInboxPayload> {
  if (useMock()) {
    return mockFetchDmInbox(tab);
  }
  return apiRequest<DmInboxPayload>({
    method: 'GET',
    path: `/api/v1/dm/inbox/?tab=${encodeURIComponent(tab)}`,
    signal: options?.signal,
  });
}

export async function startDm(userId: number): Promise<DmStartResult> {
  if (useMock()) {
    return mockStartDm(userId);
  }
  return apiRequest<DmStartResult>({
    method: 'POST',
    path: '/api/v1/dm/start/',
    body: { user_id: userId },
  });
}

export async function fetchDmRoom(
  roomId: number,
  options?: { signal?: AbortSignal }
): Promise<DmRoomPayload> {
  if (useMock()) {
    return mockFetchDmRoom(roomId);
  }
  return apiRequest<DmRoomPayload>({
    method: 'GET',
    path: `/api/v1/dm/rooms/${roomId}/`,
    signal: options?.signal,
  });
}

export async function fetchDmMessages(
  roomId: number,
  opts?: { before?: number; after?: number; signal?: AbortSignal }
): Promise<DmMessagesPage> {
  if (useMock()) {
    return mockFetchDmMessages(roomId, {
      before: opts?.before,
      after: opts?.after,
    });
  }
  const params = new URLSearchParams();
  if (opts?.before != null) params.set('before', String(opts.before));
  if (opts?.after != null) params.set('after', String(opts.after));
  const qs = params.toString();
  return apiRequest<DmMessagesPage>({
    method: 'GET',
    path: `/api/v1/dm/rooms/${roomId}/messages/${qs ? `?${qs}` : ''}`,
    signal: opts?.signal,
  });
}

export async function sendDmMessage(
  roomId: number,
  body: string
): Promise<DmSendResult> {
  if (useMock()) {
    return mockSendDmMessage(roomId, body);
  }
  return apiRequest<DmSendResult>({
    method: 'POST',
    path: `/api/v1/dm/rooms/${roomId}/messages/send/`,
    body: { body },
  });
}

/** GET /api/v1/dm/groups/?q= — invite candidates (following when q empty). */
export async function fetchGroupCandidates(
  q: string = '',
  options?: { signal?: AbortSignal }
): Promise<GroupCandidatesPayload> {
  if (useMock()) {
    return mockFetchGroupCandidates(q);
  }
  const qs = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : '';
  return apiRequest<GroupCandidatesPayload>({
    method: 'GET',
    path: `/api/v1/dm/groups/${qs}`,
    signal: options?.signal,
  });
}

/** POST /api/v1/dm/groups/ */
export async function createGroup(
  memberIds: number[],
  name?: string
): Promise<GroupCreateResult> {
  if (useMock()) {
    return mockCreateGroup(memberIds, name);
  }
  return apiRequest<GroupCreateResult>({
    method: 'POST',
    path: '/api/v1/dm/groups/',
    body: {
      member_ids: memberIds,
      ...(name?.trim() ? { name: name.trim() } : {}),
    },
  });
}

/** GET /api/v1/dm/groups/<pk>/ */
export async function fetchGroupRoom(
  roomId: number,
  options?: { signal?: AbortSignal }
): Promise<GroupRoomPayload> {
  if (useMock()) {
    return mockFetchGroupRoom(roomId);
  }
  return apiRequest<GroupRoomPayload>({
    method: 'GET',
    path: `/api/v1/dm/groups/${roomId}/`,
    signal: options?.signal,
  });
}

/** GET /api/v1/dm/groups/<pk>/messages/?before= */
export async function fetchGroupMessages(
  roomId: number,
  opts?: { before?: number; after?: number; signal?: AbortSignal }
): Promise<DmMessagesPage> {
  if (useMock()) {
    return mockFetchGroupMessages(roomId, {
      before: opts?.before,
      after: opts?.after,
    });
  }
  const params = new URLSearchParams();
  if (opts?.before != null) params.set('before', String(opts.before));
  if (opts?.after != null) params.set('after', String(opts.after));
  const qs = params.toString();
  return apiRequest<DmMessagesPage>({
    method: 'GET',
    path: `/api/v1/dm/groups/${roomId}/messages/${qs ? `?${qs}` : ''}`,
    signal: opts?.signal,
  });
}

/** POST /api/v1/dm/groups/<pk>/messages/send/ */
export async function sendGroupMessage(
  roomId: number,
  body: string,
  replyToId?: number | null
): Promise<DmSendResult> {
  if (useMock()) {
    return mockSendGroupMessage(roomId, body, replyToId);
  }
  return apiRequest<DmSendResult>({
    method: 'POST',
    path: `/api/v1/dm/groups/${roomId}/messages/send/`,
    body: {
      body,
      ...(replyToId != null ? { reply_to_id: replyToId } : {}),
    },
  });
}

/** POST /api/v1/dm/groups/<pk>/invite/ */
export async function inviteToGroup(
  roomId: number,
  memberIds: number[]
): Promise<GroupInviteResult> {
  if (useMock()) {
    return mockInviteToGroup(roomId, memberIds);
  }
  return apiRequest<GroupInviteResult>({
    method: 'POST',
    path: `/api/v1/dm/groups/${roomId}/invite/`,
    body: { member_ids: memberIds },
  });
}

/** POST /api/v1/dm/groups/<pk>/invitations/accept/ */
export async function acceptGroupInvitation(
  roomId: number
): Promise<GroupRoomPayload> {
  if (useMock()) {
    return mockAcceptGroupInvitation(roomId);
  }
  return apiRequest<GroupRoomPayload>({
    method: 'POST',
    path: `/api/v1/dm/groups/${roomId}/invitations/accept/`,
    body: {},
  });
}

/** POST /api/v1/dm/groups/<pk>/invitations/decline/ */
export async function declineGroupInvitation(
  roomId: number
): Promise<GroupDeclineResult> {
  if (useMock()) {
    return mockDeclineGroupInvitation(roomId);
  }
  return apiRequest<GroupDeclineResult>({
    method: 'POST',
    path: `/api/v1/dm/groups/${roomId}/invitations/decline/`,
    body: {},
  });
}

/** GET /api/v1/dm/message-requests/ */
export async function fetchMessageRequests(options?: {
  signal?: AbortSignal;
}): Promise<MessageRequestsPayload> {
  if (useMock()) {
    return mockFetchMessageRequests();
  }
  return apiRequest<MessageRequestsPayload>({
    method: 'GET',
    path: '/api/v1/dm/message-requests/',
    signal: options?.signal,
  });
}

/** POST /api/v1/dm/rooms/<pk>/requests/accept/ */
export async function acceptMessageRequest(
  roomId: number
): Promise<DmRoomPayload> {
  if (useMock()) {
    return mockAcceptMessageRequest(roomId);
  }
  return apiRequest<DmRoomPayload>({
    method: 'POST',
    path: `/api/v1/dm/rooms/${roomId}/requests/accept/`,
    body: {},
  });
}

/** POST /api/v1/dm/rooms/<pk>/requests/decline/ */
export async function declineMessageRequest(
  roomId: number
): Promise<MessageRequestDeclineResult> {
  if (useMock()) {
    return mockDeclineMessageRequest(roomId);
  }
  return apiRequest<MessageRequestDeclineResult>({
    method: 'POST',
    path: `/api/v1/dm/rooms/${roomId}/requests/decline/`,
    body: {},
  });
}
