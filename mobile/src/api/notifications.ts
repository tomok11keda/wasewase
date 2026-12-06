/**
 * Notifications API — SPA-compatible `/api/v1/notifications/*`.
 */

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
 */
export function resolveNotificationRoute(
  spaPath: string | null | undefined
): string | null {
  if (!spaPath) return null;
  const path = spaPath.split('?')[0]?.trim() || '';
  const post = path.match(/^\/posts\/(\d+)\/?$/);
  if (post) return `/posts/${post[1]}`;
  const user = path.match(/^\/users\/(\d+)\/?$/);
  if (user) return `/users/${user[1]}`;
  const dm = path.match(/^\/dm\/(\d+)\/?$/);
  if (dm) return `/dm/${dm[1]}`;
  return null;
}
