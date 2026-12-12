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
  const ownership = load('src/push/pushOwnership.ts', deps);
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
