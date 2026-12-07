/**
 * Notifications API — SPA-compatible `/api/v1/notifications/*`.
 */

import type { Href } from 'expo-router';

import { apiConfig } from '@/src/api/config';
import { apiRequest } from '@/src/api/client';
import type {
  NotificationsMarkReadPayload,
  NotificationsPayload,
  NotificationsUnreadPayload,
} from '@/src/api/notificationTypes';
import {
  mockFetchNotifications,
  mockFetchNotificationsUnread,
  mockMarkNotificationsRead,
} from '@/src/mocks/comms';

function useMock(): boolean {
  return apiConfig.useNativeAuthMock || !apiConfig.allowLiveNetwork;
}

/**
 * @param markRead default true (opening list marks read). Pass false for peek (`?mark_read=0`).
 */
export async function fetchNotifications(
  markRead: boolean = true,
  options?: { signal?: AbortSignal }
): Promise<NotificationsPayload> {
  if (useMock()) {
    return mockFetchNotifications(markRead);
  }
  const qs = markRead ? '' : '?mark_read=0';
  return apiRequest<NotificationsPayload>({
    method: 'GET',
    path: `/api/v1/notifications/${qs}`,
    signal: options?.signal,
  });
}

export async function fetchNotificationsUnread(options?: {
  signal?: AbortSignal;
}): Promise<NotificationsUnreadPayload> {
  if (useMock()) {
    return mockFetchNotificationsUnread();
  }
  return apiRequest<NotificationsUnreadPayload>({
    method: 'GET',
    path: '/api/v1/notifications/unread-count/',
    signal: options?.signal,
  });
}

export async function markNotificationsRead(): Promise<NotificationsMarkReadPayload> {
  if (useMock()) {
    return mockMarkNotificationsRead();
  }
  return apiRequest<NotificationsMarkReadPayload>({
    method: 'POST',
    path: '/api/v1/notifications/mark-read/',
  });
}

/**
 * Heuristic native route from SPA spa_path when parseable.
 * Returns null when we should leave navigation alone / unsupported.
 *
 * Object Hrefs (`pathname` + `params`) satisfy Expo Router typed routes for
 * dynamic segments; a plain `string` does not once `.expo/types/router.d.ts`
 * is generated.
 */
export function resolveNotificationRoute(
  spaPath: string | null | undefined
): Href | null {
  if (!spaPath) return null;
  const path = spaPath.split('?')[0]?.trim() || '';
  const post = path.match(/^\/posts\/(\d+)\/?$/);
  if (post) {
    return { pathname: '/posts/[id]', params: { id: post[1] } };
  }
  const user = path.match(/^\/users\/(\d+)\/?$/);
  if (user) {
    return { pathname: '/users/[id]', params: { id: user[1] } };
  }
  const dm = path.match(/^\/dm\/(\d+)\/?$/);
  if (dm) {
    return { pathname: '/dm/[roomId]', params: { roomId: dm[1] } };
  }
  // Course talk (Capacitor spa_path: /courses/:offeringId/talk)
  const courseTalk = path.match(/^\/courses\/(\d+)\/talk\/?$/);
  if (courseTalk) {
    return {
      pathname: '/courses/[id]/talk',
      params: { id: courseTalk[1] },
    };
  }
  const course = path.match(/^\/courses\/(\d+)\/?$/);
  if (course) {
    return { pathname: '/courses/[id]', params: { id: course[1] } };
  }
  const fleaChat = path.match(/^\/flea\/chats\/(\d+)\/?$/);
  if (fleaChat) {
    return {
      pathname: '/flea/chats/[roomId]',
      params: { roomId: fleaChat[1] },
    };
  }
  return null;
}
