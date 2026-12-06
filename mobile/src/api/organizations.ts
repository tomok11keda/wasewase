/**
 * Organizations + recruiting chat API.
 * Paths mirror Django `/api/v1/organizations/…` and `/api/v1/recruiting-chats/…`.
 * No org-follow endpoint exists — join/leave recruiting chat instead.
 */

import { apiRequest } from '@/src/api/client';
import { apiConfig } from '@/src/api/config';
import {
  mockFetchMeOrganizations,
  mockFetchOrganizationDetail,
  mockFetchOrganizationEvents,
  mockFetchOrganizationPosts,
  mockFetchRecruitingMessages,
  mockFetchRecruitingRoom,
  mockJoinRecruitingChat,
  mockLeaveRecruitingChat,
  mockSendRecruitingMessage,
  type MeOrganizationsPayload,
  type OrganizationEventsPayload,
  type OrganizationPostsPayload,
  type OrganizationProfilePayload,
  type RecruitingChatMessage,
  type RecruitingJoinResult,
  type RecruitingRoomPayload,
} from '@/src/mocks/organizations';

function useMock(): boolean {
  return apiConfig.useNativeAuthMock || !apiConfig.allowLiveNetwork;
}

export type {
  MeOrganizationsPayload,
  OrganizationCard,
  OrganizationEventCard,
  OrganizationEventsPayload,
  OrganizationPostsPayload,
  OrganizationProfilePayload,
  RecruitingChatMessage,
  RecruitingChatSummary,
  RecruitingJoinResult,
  RecruitingRoomPayload,
} from '@/src/mocks/organizations';

export async function fetchMeOrganizations(
  options?: { signal?: AbortSignal }
): Promise<MeOrganizationsPayload> {
  if (useMock()) {
    return mockFetchMeOrganizations();
  }
  return apiRequest<MeOrganizationsPayload>({
    method: 'GET',
    path: '/api/v1/me/organizations/',
    signal: options?.signal,
  });
}

export async function fetchOrganizationDetail(
  slug: string,
  options?: { signal?: AbortSignal }
): Promise<OrganizationProfilePayload> {
  if (useMock()) {
    return mockFetchOrganizationDetail(slug);
  }
  return apiRequest<OrganizationProfilePayload>({
    method: 'GET',
    path: `/api/v1/organizations/${encodeURIComponent(slug)}/`,
    signal: options?.signal,
  });
}

export async function fetchOrganizationPosts(
  slug: string,
  params: { offset?: number; limit?: number; scope?: string } = {},
  options?: { signal?: AbortSignal }
): Promise<OrganizationPostsPayload> {
  if (useMock()) {
    return mockFetchOrganizationPosts(slug);
  }
  const qs = new URLSearchParams();
  if (params.offset != null) qs.set('offset', String(params.offset));
  if (params.limit != null) qs.set('limit', String(params.limit));
  if (params.scope) qs.set('scope', params.scope);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiRequest<OrganizationPostsPayload>({
    method: 'GET',
    path: `/api/v1/organizations/${encodeURIComponent(slug)}/posts/${suffix}`,
    signal: options?.signal,
  });
}

export async function fetchOrganizationEvents(
  slug: string,
  params: { offset?: number; limit?: number } = {},
  options?: { signal?: AbortSignal }
): Promise<OrganizationEventsPayload> {
  if (useMock()) {
    return mockFetchOrganizationEvents(slug);
  }
  const qs = new URLSearchParams();
  if (params.offset != null) qs.set('offset', String(params.offset));
  if (params.limit != null) qs.set('limit', String(params.limit));
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiRequest<OrganizationEventsPayload>({
    method: 'GET',
    path: `/api/v1/organizations/${encodeURIComponent(slug)}/events/${suffix}`,
    signal: options?.signal,
  });
}

export async function joinRecruitingChat(
  slug: string,
  chatId?: number
): Promise<RecruitingJoinResult> {
  if (useMock()) {
    return mockJoinRecruitingChat(slug, chatId);
  }
  const body = chatId != null ? { chat_id: chatId } : {};
  return apiRequest<RecruitingJoinResult>({
    method: 'POST',
    path: `/api/v1/organizations/${encodeURIComponent(slug)}/recruiting-chat/join/`,
    body,
  });
}

export async function leaveRecruitingChat(
  slug: string,
  chatId?: number
): Promise<{ ok: true; left: boolean; recruiting_chat?: unknown }> {
  if (useMock()) {
    return mockLeaveRecruitingChat(slug, chatId);
  }
  const body = chatId != null ? { chat_id: chatId } : {};
  return apiRequest<{ ok: true; left: boolean; recruiting_chat?: unknown }>({
    method: 'POST',
    path: `/api/v1/organizations/${encodeURIComponent(slug)}/recruiting-chat/leave/`,
    body,
  });
}

export async function fetchRecruitingRoom(
  roomPk: number,
  options?: { signal?: AbortSignal }
): Promise<RecruitingRoomPayload> {
  if (useMock()) {
    return mockFetchRecruitingRoom(roomPk);
  }
  return apiRequest<RecruitingRoomPayload>({
    method: 'GET',
    path: `/api/v1/recruiting-chats/${roomPk}/`,
    signal: options?.signal,
  });
}

export async function fetchRecruitingMessages(
  roomPk: number,
  params: { before?: number; after?: number } = {},
  options?: { signal?: AbortSignal }
): Promise<{
  ok: true;
  messages: RecruitingChatMessage[];
  has_more?: boolean;
  next_before?: number | null;
}> {
  if (useMock()) {
    return mockFetchRecruitingMessages(roomPk, params);
  }
  const qs = new URLSearchParams();
  if (params.before != null) qs.set('before', String(params.before));
  if (params.after != null) qs.set('after', String(params.after));
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiRequest<{
    ok: true;
    messages: RecruitingChatMessage[];
    has_more?: boolean;
    next_before?: number | null;
  }>({
    method: 'GET',
    path: `/api/v1/recruiting-chats/${roomPk}/messages/${suffix}`,
    signal: options?.signal,
  });
}

export async function sendRecruitingMessage(
  roomPk: number,
  body: string
): Promise<RecruitingChatMessage> {
  if (useMock()) {
    return mockSendRecruitingMessage(roomPk, body);
  }
  const data = await apiRequest<{
    ok: boolean;
    message: RecruitingChatMessage;
    error?: string;
  }>({
    method: 'POST',
    path: `/api/v1/recruiting-chats/${roomPk}/messages/send/`,
    body: { body },
  });
  if (!data.ok || !data.message) {
    throw new Error(data.error || 'send_failed');
  }
  return data.message;
}
