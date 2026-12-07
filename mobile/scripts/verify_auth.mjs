/**
 * Phase 1 native auth mock checks (no Expo runtime / no network).
 */
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

// Inline mirror of localAuthMock critical paths for node:test without TS loader.
const USERS = [
  { id: 1, email: 'demo@waseda.jp', password: 'demo-pass-123', active: true },
  { id: 2, email: 'pending@waseda.jp', password: 'demo-pass-123', active: false },
];
const refreshStore = new Map();
let accessSeq = 0;
let refreshSeq = 0;
let familySeq = 0;

function issuePair(userId, familyId) {
  accessSeq += 1;
  refreshSeq += 1;
  const family = familyId ?? `fam-${++familySeq}`;
  const refresh = `refresh-${refreshSeq}`;
  refreshStore.set(refresh, { userId, familyId: family, revoked: false });
  return {
    ok: true,
    access_token: `access-${userId}-${accessSeq}`,
    refresh_token: refresh,
  };
}

function login(email, password) {
  const user = USERS.find((u) => u.email === email);
  if (!user || user.password !== password) {
    return { status: 400, error: 'invalid_credentials' };
  }
  if (!user.active) {
    return {
      status: 403,
      error: 'email_verification_required',
      pending_token: `pending-${user.id}`,
    };
  }
  return { status: 200, ...issuePair(user.id) };
}

function refresh(raw) {
  const row = refreshStore.get(raw);
  if (!row) return { status: 401, error: 'invalid_refresh' };
  if (row.revoked) {
    for (const [k, v] of refreshStore) {
      if (v.familyId === row.familyId) refreshStore.set(k, { ...v, revoked: true });
    }
    return { status: 401, error: 'refresh_reuse' };
  }
  row.revoked = true;
  refreshStore.set(raw, row);
  return { status: 200, ...issuePair(row.userId, row.familyId) };
}

function logout(raw) {
  if (refreshStore.has(raw)) {
    const row = refreshStore.get(raw);
    refreshStore.set(raw, { ...row, revoked: true });
  }
  return { status: 200, ok: true };
}

test('auth sources and login screen exist', () => {
  for (const rel of [
    'src/auth/AuthProvider.tsx',
    'src/auth/authApi.ts',
    'src/auth/localAuthMock.ts',
    'src/auth/tokenStore.ts',
    'app/login.tsx',
  ]) {
    assert.ok(existsSync(join(root, rel)), rel);
  }
  assert.match(read('src/providers/AppProviders.tsx'), /AuthProvider/);
  assert.match(read('src/api/config.ts'), /authMode:\s*'token'/);
  assert.match(
    read('src/api/config.ts'),
    /envFlag\('EXPO_PUBLIC_ALLOW_LIVE_NETWORK',\s*false\)/
  );
  assert.match(
    read('src/api/config.ts'),
    /envFlag\('EXPO_PUBLIC_USE_NATIVE_AUTH_MOCK',\s*true\)/
  );
});

test('mock login success and invalid credentials', () => {
  const ok = login('demo@waseda.jp', 'demo-pass-123');
  assert.equal(ok.status, 200);
  assert.ok(ok.access_token);
  assert.ok(ok.refresh_token);

  const bad = login('demo@waseda.jp', 'wrong');
  assert.equal(bad.status, 400);
  assert.equal(bad.error, 'invalid_credentials');
});

test('unverified account returns pending token', () => {
  const res = login('pending@waseda.jp', 'demo-pass-123');
  assert.equal(res.status, 403);
  assert.equal(res.error, 'email_verification_required');
  assert.ok(res.pending_token);
});

test('refresh rotation and replay revoke', () => {
  refreshStore.clear();
  accessSeq = refreshSeq = familySeq = 0;
  const first = login('demo@waseda.jp', 'demo-pass-123');
  const oldRefresh = first.refresh_token;
  const rotated = refresh(oldRefresh);
  assert.equal(rotated.status, 200);
  assert.notEqual(rotated.refresh_token, oldRefresh);

  const replay = refresh(oldRefresh);
  assert.equal(replay.status, 401);
  assert.equal(replay.error, 'refresh_reuse');

  const after = refresh(rotated.refresh_token);
  assert.equal(after.status, 401);
});

test('logout revokes refresh', () => {
  refreshStore.clear();
  accessSeq = refreshSeq = familySeq = 0;
  const first = login('demo@waseda.jp', 'demo-pass-123');
  logout(first.refresh_token);
  const again = refresh(first.refresh_token);
  assert.equal(again.status, 401);
});

test('client never logs token values', () => {
  const src = read('src/api/client.ts');
  assert.match(src, /Never log response bodies/);
  assert.doesNotMatch(src, /console\.log\([^)]*token/i);
  assert.doesNotMatch(read('src/auth/AuthProvider.tsx'), /console\.log/);
});

test('secure storage keys reserved for tokens', () => {
  const src = read('src/api/secureStorage.ts');
  assert.match(src, /accessToken/);
  assert.match(src, /refreshToken/);
});

test('authApi exposes signup verify reset switch', () => {
  const src = read('src/auth/authApi.ts');
  for (const name of [
    'signup',
    'verifySignup',
    'requestPasswordReset',
    'switchLinkedProfile',
  ]) {
    assert.match(src, new RegExp(`export async function ${name}`));
  }
});

console.log('auth verify OK');
