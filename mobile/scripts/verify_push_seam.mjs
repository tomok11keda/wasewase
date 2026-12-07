/**
 * Push seam present; expo-notifications still absent (P0-3).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

test('push registration seam exists and stays unavailable without native module', () => {
  const src = read('src/push/pushRegistration.ts');
  assert.match(src, /ensurePushRegistration/);
  assert.match(src, /expo-notifications_not_installed/);
  assert.doesNotMatch(src, /from ['"]expo-notifications['"]/);
});

test('AuthProvider calls push seam on login/logout paths', () => {
  const auth = read('src/auth/AuthProvider.tsx');
  assert.match(auth, /ensurePushRegistration/);
  assert.match(auth, /ensurePushUnregister/);
});

test('package still omits expo-notifications', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.dependencies['expo-notifications'], undefined);
});

console.log('push seam verify OK');
