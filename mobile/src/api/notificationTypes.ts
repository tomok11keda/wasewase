/**
 * Notification wire contracts — aligned with SPA
 * frontend/src/features/notifications/api.ts and Django /api/v1/notifications/*.
 */

export type NotificationItem = {
  id: number;
  message: string;
  link: string;
  spa_path: string;
  is_read: boolean;
  created_at: string;
};

export type NotificationsPayload = {
  ok: boolean;
  notifications: NotificationItem[];
  unread_count: number;
  marked_count: number;
  pending_follow_request_count?: number;
};

export type NotificationsUnreadPayload = {
  ok: boolean;
  unread_count: number;
};

export type NotificationsMarkReadPayload = {
  ok: boolean;
  unread_count: number;
  marked_count: number;
};
