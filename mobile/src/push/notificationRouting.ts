/**
 * Map FCM / APNs notification payloads → Expo Router hrefs.
 * Django send path puts Capacitor-style paths in `data.link` (see push_services).
 */

import { resolveDeepLink } from '@/src/navigation/deepLinks';

export type NotificationData = Record<string, unknown> | undefined | null;

function pickLink(data: NotificationData): string | null {
  if (!data || typeof data !== 'object') return null;
  for (const key of ['link', 'url', 'path', 'deep_link', 'deepLink']) {
    const value = data[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return null;
}

/** Resolve notification data to an Expo Router href (defaults to home). */
export function hrefFromNotificationData(data: NotificationData): string {
  const link = pickLink(data);
  if (!link) return '/(tabs)';
  return resolveDeepLink(link).href;
}
