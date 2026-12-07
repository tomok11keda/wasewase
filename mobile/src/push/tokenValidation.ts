/**
 * Mirror Django `app.push_services.is_likely_apns_device_token` so we never
 * POST raw APNs hex into DevicePushToken (FCM-only store).
 */

const APNS_DEVICE_TOKEN_RE = /^[0-9a-fA-F]{64}$|^[0-9a-fA-F]{128}$/;

export function isLikelyApnsDeviceToken(token: string): boolean {
  return APNS_DEVICE_TOKEN_RE.test(String(token || '').trim());
}

/** Expo Push Service tokens are incompatible with Django firebase-admin FCM send. */
export function isExpoPushToken(token: string): boolean {
  const value = String(token || '').trim();
  return (
    value.startsWith('ExponentPushToken[') ||
    value.startsWith('ExpoPushToken[')
  );
}

/**
 * Tokens Django / FCM can address. Rejects APNs hex and Expo push tokens.
 * FCM registration tokens are typically longer and often contain `:`.
 */
export function isRegisterableFcmToken(token: string): boolean {
  const value = String(token || '').trim();
  if (!value || value.length < 20) return false;
  if (isLikelyApnsDeviceToken(value)) return false;
  if (isExpoPushToken(value)) return false;
  return true;
}
