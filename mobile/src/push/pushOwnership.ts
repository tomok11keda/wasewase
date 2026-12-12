/**
 * Rebind the device FCM token to the active profile after linked-profile
 * transitions. Mirrors SPA NativePushSessionSync (sync on me.user.id change).
 *
 * Server `/api/push-token/` stores one row per token and reassigns `user`
 * on POST — so a forced register after A→B→A prevents residual pushes to
 * the previous profile.
 */

import {
  ensurePushRegistration,
  ensurePushUnregister,
  getLastRegisteredPushToken,
  invalidatePushRegistrationCache,
  __resetPushRegistrationStateForTests,
} from '@/src/push/pushRegistration';

let lastBoundUserId: number | null = null;
let syncInFlight: Promise<PushOwnershipResult> | null = null;

export type PushOwnershipResult =
  | { status: 'bound'; userId: number; token: string | null }
  | { status: 'cleared' }
  | { status: 'skipped'; reason: string }
  | { status: 'error'; message: string };

export function getLastBoundPushUserId(): number | null {
  return lastBoundUserId;
}

/**
 * Force ownership sync for `userId`. When null, best-effort unregister.
 * Always re-POSTs on user change even if the FCM token string is unchanged
 * (pushRegistration's lastToken short-circuit would otherwise skip the move).
 */
export async function syncPushOwnershipForUser(
  userId: number | null
): Promise<PushOwnershipResult> {
  if (syncInFlight) return syncInFlight;
  syncInFlight = (async () => {
    if (userId == null) {
      lastBoundUserId = null;
      const result = await ensurePushUnregister();
      if (result.status === 'error') {
        return { status: 'error', message: result.message };
      }
      return { status: 'cleared' };
    }
    if (lastBoundUserId === userId && getLastRegisteredPushToken()) {
      return {
        status: 'bound',
        userId,
        token: getLastRegisteredPushToken(),
      };
    }
    // Drop the in-memory "already registered" short-circuit so POST runs.
    invalidatePushRegistrationCache();
    const result = await ensurePushRegistration();
    if (result.status === 'registered') {
      lastBoundUserId = userId;
      return { status: 'bound', userId, token: result.token };
    }
    if (result.status === 'skipped' || result.status === 'unavailable') {
      return { status: 'skipped', reason: result.reason };
    }
    return {
      status: 'error',
      message: result.status === 'error' ? result.message : 'sync_failed',
    };
  })();
  try {
    return await syncInFlight;
  } finally {
    syncInFlight = null;
  }
}

/** After an explicit unregister (e.g. logout), drop the bound-user cache. */
export function clearPushOwnershipState(): void {
  lastBoundUserId = null;
}

/** Test helper. */
export function __resetPushOwnershipForTests(): void {
  lastBoundUserId = null;
  syncInFlight = null;
  __resetPushRegistrationStateForTests();
}
