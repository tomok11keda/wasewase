/**
 * Resolve media URLs for RN Image.
 * Django local storage often returns `/media/...` relative paths.
 * Cloudinary / absolute https URLs are returned unchanged.
 * Never rewrites production CDN hosts.
 */

import { apiConfig } from '@/src/api/config';

export function resolveMediaUrl(
  url: string | null | undefined
): string | null {
  const raw = (url || '').trim();
  if (!raw) return null;
  if (/^https?:\/\//i.test(raw) || raw.startsWith('data:')) {
    return raw;
  }
  const base = apiConfig.apiBaseUrl.replace(/\/$/, '');
  if (raw.startsWith('//')) {
    // Protocol-relative — prefer https for device ATS
    return `https:${raw}`;
  }
  if (raw.startsWith('/')) {
    return `${base}${raw}`;
  }
  return `${base}/${raw}`;
}
