import {
  ensurePushRegistration,
  ensurePushUnregister as removeDevice,
  getLastRegisteredPushToken,
  invalidatePushRegistrationCache,
  __resetPushRegistrationStateForTests,
} from '@/src/push/pushRegistration';

export type PushOwnershipResult =
  | { status: 'bound'; userId: number; token: string | null }
  | { status: 'cleared' }
  | { status: 'skipped'; reason: string }
  | { status: 'error'; message: string };

let desired: number | null = null;
let bound: number | null = null;
let generation = 0;
let tail: Promise<unknown> = Promise.resolve();
let pending: Promise<PushOwnershipResult> | null = null;
let retry: ReturnType<typeof setTimeout> | undefined;
let failures = 0;
let running: AbortController | undefined;

export function getLastBoundPushUserId() { return bound; }

// Keep the queue even when the session changes. A late DELETE must drain
// before the next POST, and an old completion must never publish ownership.
export function clearPushOwnershipState() {
  generation++;
  desired = bound = null;
  pending = null;
  failures = 0;
  clearTimeout(retry);
  invalidatePushRegistrationCache();
}

function enqueue(work: () => Promise<PushOwnershipResult>) {
  const result = tail.then(work).catch((): PushOwnershipResult =>
    ({ status: 'error', message: 'push_sync_failed' }));
  tail = result;
  return result;
}

export function ensurePushUnregister(options: { signal?: AbortSignal } = {}) {
  const token = getLastRegisteredPushToken();
  clearPushOwnershipState();
  // A stuck native token lookup must not consume the logout DELETE budget.
  running?.abort();
  return enqueue(async () => {
    const result = await removeDevice({ ...options, token });
    return result.status === 'error' ? result : { status: 'cleared' };
  });
}

export function syncPushOwnershipForUser(
  userId: number | null, force = false,
): Promise<PushOwnershipResult> {
  if (userId == null) return ensurePushUnregister();
  if (desired !== userId) {
    clearPushOwnershipState();
    desired = userId;
  } else if (!force && pending) {
    return pending;
  }
  clearTimeout(retry);
  const ticket = ++generation;
  const current = () => generation === ticket;
  const result = enqueue(async () => {
    if (!current()) return { status: 'skipped', reason: 'superseded' };
    if (!force && bound === userId && getLastRegisteredPushToken()) {
      return { status: 'bound', userId, token: getLastRegisteredPushToken() };
    }
    bound = null;
    invalidatePushRegistrationCache();
    const controller = new AbortController();
    running = controller;
    const timer = setTimeout(() => controller.abort(), 20000);
    try {
      const registration = await Promise.race([
        ensurePushRegistration({ userId, signal: controller.signal, current }),
        new Promise<never>((_, reject) => controller.signal.addEventListener(
          'abort', () => reject(new Error('push_timeout')), { once: true })),
      ]);
      if (!current()) return { status: 'skipped', reason: 'superseded' };
      if (registration.status === 'registered') {
        bound = userId;
        failures = 0;
        return { status: 'bound', userId, token: registration.token };
      }
      if (registration.status === 'skipped' &&
          ['permission_denied', 'permission_undetermined', 'web', 'auth_mock',
           'live_network_off', 'apns_token_not_supported'].includes(registration.reason)) {
        return registration;
      }
      return { status: 'error', message: 'push_registration_unavailable' };
    } finally {
      running = undefined;
      clearTimeout(timer);
    }
  });
  pending = result;
  void result.then(outcome => {
    if (!current()) return;
    pending = null;
    if (outcome.status === 'error') {
      const delay = Math.min(60000, 1000 * 2 ** Math.min(failures++, 6));
      retry = setTimeout(() => {
        if (current()) void syncPushOwnershipForUser(userId);
      }, delay);
    }
  });
  return result;
}

// FCM rotation and foreground recovery always use the latest authenticated
// owner. Never capture a profile in a native listener that outlives it.
export function recheckPushOwnership() {
  if (desired != null) return syncPushOwnershipForUser(desired, true);
}

export function __resetPushOwnershipForTests() {
  clearPushOwnershipState();
  __resetPushRegistrationStateForTests();
}
