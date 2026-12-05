/**
 * DM API — SPA-compatible `/api/v1/dm/*`.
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
} from '@/src/api/dmTypes';
import {
  mockFetchDmInbox,
  mockFetchDmMessages,
  mockFetchDmRoom,
  mockSendDmMessage,
  mockStartDm,
} from '@/src/mocks/comms';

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
