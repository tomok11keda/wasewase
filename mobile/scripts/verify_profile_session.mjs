/**
 * Phase B: request fence + push ownership sync seams (no live FCM / device).
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { load } from './lib/load_ts.mjs';

test('request fence aborts prior generation and marks responses stale', () => {
  const fence = load('src/api/requestFence.ts', {}, { AbortController });
  fence.__resetRequestFenceForTests();
  const g0 = fence.getRequestFenceGeneration();
  const signal0 = fence.getRequestFenceSignal();
  assert.equal(signal0.aborted, false);
  const g1 = fence.bumpRequestFence();
  assert.equal(g1, g0 + 1);
  assert.equal(signal0.aborted, true);
  assert.equal(fence.isFenceCurrent(g0), false);
  assert.equal(fence.isFenceCurrent(g1), true);
  assert.equal(fence.getRequestFenceSignal().aborted, false);
});

test('push ownership forces rebind when user id changes', async () => {
  const calls = [];
  const deps = {
    '@/src/push/pushRegistration': {
      getLastRegisteredPushToken: () => calls.at(-1)?.token ?? null,
      invalidatePushRegistrationCache: () => { calls.push({ type: 'invalidate' }); },
      ensurePushRegistration: async () => {
        calls.push({ type: 'register', token: 'fcm-same' });
        return { status: 'registered', token: 'fcm-same' };
      },
      ensurePushUnregister: async () => {
        calls.push({ type: 'unregister' });
        return { status: 'unregistered' };
      },
      __resetPushRegistrationStateForTests: () => {},
    },
  };
  const ownership = load('src/push/pushOwnership.ts', deps, { AbortController, setTimeout, clearTimeout });
  ownership.__resetPushOwnershipForTests();
  const a = await ownership.syncPushOwnershipForUser(1);
  assert.equal(a.status, 'bound');
  assert.equal(a.userId, 1);
  // Same user short-circuits without another register when token already bound.
  const again = await ownership.syncPushOwnershipForUser(1);
  assert.equal(again.status, 'bound');
  assert.equal(calls.filter((c) => c.type === 'register').length, 1);
  // A→B must invalidate + register even for the same FCM string.
  const b = await ownership.syncPushOwnershipForUser(2);
  assert.equal(b.status, 'bound');
  assert.equal(b.userId, 2);
  assert.ok(calls.some((c) => c.type === 'invalidate'));
  assert.equal(calls.filter((c) => c.type === 'register').length, 2);
  // B→A again.
  await ownership.syncPushOwnershipForUser(1);
  assert.equal(calls.filter((c) => c.type === 'register').length, 3);
  await ownership.syncPushOwnershipForUser(null);
  assert.ok(calls.some((c) => c.type === 'unregister'));
  assert.equal(ownership.getLastBoundPushUserId(), null);
});

test('DM room screens reset local composer state when userId changes', () => {
  for (const path of [
    'app/dm/[roomId].tsx',
    'app/dm/groups/[roomId].tsx',
  ]) {
    const src = readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
    assert.match(src, /setDraft\(''\)/);
    assert.match(src, /setLocalExtras\(\[\]\)/);
    assert.match(src, /\[userId\]/);
  }
});

test('AuthProvider changeProfile bumps fence and syncs push ownership', () => {
  const src = readFileSync(
    new URL('../src/auth/AuthProvider.tsx', import.meta.url),
    'utf8'
  );
  assert.match(src, /bumpRequestFence/);
  assert.match(src, /syncPushOwnershipForUser/);
  assert.match(src, /queryClient\.clear/);
});

function pushHarness() {
  const calls = [];
  const timers = new Map();
  let owner = null;
  let fail = false;
  let release;
  let barrier;
  const pause = () => { barrier = new Promise(resolve => { release = resolve; }); };
  const deps = {
    getLastRegisteredPushToken: () => owner ? 'same-device' : null,
    invalidatePushRegistrationCache() {},
    async ensurePushRegistration({ userId } = {}) {
      calls.push(['POST', userId]);
      if (barrier) await barrier;
      if (fail) throw new Error('offline');
      owner = userId;
      return { status: 'registered', token: 'same-device' };
    },
    async ensurePushUnregister() {
      calls.push(['DELETE']);
      if (barrier) await barrier;
      owner = null;
      return { status: 'unregistered' };
    },
  };
  const api = load('src/push/pushOwnership.ts', { '@/src/push/pushRegistration': deps }, {
    AbortController,
    setTimeout: (fn, ms) => { timers.set(fn, ms); return fn; },
    clearTimeout: fn => timers.delete(fn),
  });
  return { api, calls, timers, pause, resume: () => release(), owner: () => owner,
    offline: value => { fail = value; } };
}

test('restore during delayed DELETE re-registers instead of sharing the DELETE result', async () => {
  const h = pushHarness();
  h.pause();
  const deleting = h.api.syncPushOwnershipForUser(null);
  await new Promise(setImmediate);
  const restoring = h.api.syncPushOwnershipForUser(8);
  h.resume();
  await deleting;
  assert.equal((await restoring).status, 'bound');
  assert.deepEqual(h.calls, [['DELETE'], ['POST', 8]]);
  assert.equal(h.owner(), 8);
});

test('delayed A, rapid B→A→B and duplicate effects finish on B', async () => {
  const h = pushHarness();
  h.pause();
  const sync = h.api.syncPushOwnershipForUser;
  const first = sync(1);
  await new Promise(setImmediate);
  const burst = [sync(8), sync(1), sync(8), sync(8)];
  assert.equal(h.calls.length, 1);
  h.resume();
  await Promise.all([first, ...burst]);
  assert.deepEqual(h.calls, [['POST', 1], ['POST', 8]]);
  assert.equal(h.owner(), 8);
  assert.equal(h.api.getLastBoundPushUserId(), 8);
});

test('network failure retries current owner; stale retry cannot rebind after logout', async () => {
  const h = pushHarness();
  h.offline(true);
  assert.equal((await h.api.syncPushOwnershipForUser(8)).status, 'error');
  const [retry] = h.timers.keys();
  assert.equal(h.timers.get(retry), 1000);
  h.offline(false);
  retry();
  await new Promise(setImmediate);
  assert.equal(h.owner(), 8);
  await h.api.ensurePushUnregister();
  retry();
  await new Promise(setImmediate);
  assert.equal(h.owner(), null);
  assert.equal(h.calls.length, 3);
});

test('restart rebinds once, rotation rechecks, logout suppresses background callbacks', async () => {
  const h = pushHarness();
  assert.equal(h.api.recheckPushOwnership(), undefined);
  await Promise.all([h.api.syncPushOwnershipForUser(8), h.api.syncPushOwnershipForUser(8)]);
  await h.api.recheckPushOwnership();
  assert.deepEqual(h.calls, [['POST', 8], ['POST', 8]]);
  await h.api.ensurePushUnregister();
  assert.equal(h.api.recheckPushOwnership(), undefined);
  assert.equal(h.owner(), null);
});

test('hung native acquisition times out and releases queue for new owner', async () => {
  const h = pushHarness();
  h.pause();
  const first = h.api.syncPushOwnershipForUser(8);
  await new Promise(setImmediate);
  const [timeout] = h.timers.keys();
  timeout();
  assert.equal((await first).status, 'error');
  h.resume();
  await h.api.syncPushOwnershipForUser(1);
  assert.equal(h.owner(), 1);
  assert.equal(h.timers.size, 0);
});

test('bootstrap does not DELETE during restore, offline, or sign-out; follows user id', () => {
  let auth;
  const requests = [];
  const bootstrap = load('src/push/PushNotificationBootstrap.tsx', {
    'expo-router': { router: {} },
    react: { useEffect: fn => fn(), useRef: current => ({ current }) },
    'react-native': {
      Platform: { OS: 'web' }, // skip the native tap listener
      AppState: { addEventListener: () => ({ remove() {} }) },
    },
    '@/src/auth/AuthProvider': { useAuth: () => auth },
    '@/src/push/notificationRouting': {},
    '@/src/push/pushRegistration': {},
    '@/src/push/pushOwnership': { syncPushOwnershipForUser: id => requests.push(id) },
  });
  for (const [status, id] of [
    ['bootstrapping', null], ['authenticated', 8], ['offline', 8],
    ['authenticated', 1], ['unauthenticated', null],
  ]) {
    auth = { status, me: id ? { user: { id } } : null };
    bootstrap.PushNotificationBootstrap();
  }
  assert.deepEqual(requests, [8, 1]);
});

test('logout cancels a stalled registration without waiting for its deadline', async () => {
  const h = pushHarness();
  h.pause();
  const old = h.api.syncPushOwnershipForUser(8);
  await new Promise(setImmediate);
  const logout = h.api.ensurePushUnregister();
  await new Promise(setImmediate);
  assert.deepEqual(h.calls, [['POST', 8], ['DELETE']]);
  h.resume();
  await Promise.all([old, logout]);
  assert.equal(h.api.getLastBoundPushUserId(), null);
  assert.equal(h.timers.size, 0);
});
