/**
 * Push: FCM via RNFirebase + expo-notifications; Django /api/push-token/ only.
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const repo = join(root, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

const APNS_DEVICE_TOKEN_RE = /^[0-9a-fA-F]{64}$|^[0-9a-fA-F]{128}$/;
function isLikelyApnsDeviceToken(token) {
  return APNS_DEVICE_TOKEN_RE.test(String(token || '').trim());
}
function isExpoPushToken(token) {
  const value = String(token || '').trim();
  return (
    value.startsWith('ExponentPushToken[') ||
    value.startsWith('ExpoPushToken[')
  );
}
function isRegisterableFcmToken(token) {
  const value = String(token || '').trim();
  if (!value || value.length < 20) return false;
  if (isLikelyApnsDeviceToken(value)) return false;
  if (isExpoPushToken(value)) return false;
  return true;
}

test('expo-notifications + RNFirebase messaging are dependencies', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.match(pkg.dependencies['expo-notifications'], /^~?58\./);
  assert.ok(pkg.dependencies['@react-native-firebase/app']);
  assert.ok(pkg.dependencies['@react-native-firebase/messaging']);
  assert.ok(pkg.dependencies['expo-build-properties']);
  const cfg = read('app.config.ts');
  assert.match(cfg, /'expo-notifications'/);
  assert.match(cfg, /@react-native-firebase\/app/);
  assert.match(cfg, /@react-native-firebase\/messaging/);
  assert.match(cfg, /useFrameworks:\s*'dynamic'/);
  assert.match(cfg, /UIBackgroundModes/);
});

test('registration uses FCM resolver and /api/push-token/ only', () => {
  const api = read('src/api/pushToken.ts');
  assert.match(api, /\/api\/push-token\//);
  const reg = read('src/push/pushRegistration.ts');
  assert.match(reg, /resolveFcmRegistrationToken/);
  assert.match(reg, /registerPushToken/);
  assert.doesNotMatch(reg, /getExpoPushTokenAsync/);
  const fcm = read('src/push/fcmToken.ts');
  assert.match(fcm, /@react-native-firebase\/messaging/);
  assert.match(fcm, /getMessaging/);
  assert.match(fcm, /getToken/);
  assert.match(fcm, /onTokenRefresh/);
  assert.match(fcm, /getDevicePushTokenAsync/);
  assert.doesNotMatch(fcm, /getExpoPushTokenAsync/);
  assert.doesNotMatch(fcm, /exp\.host|expo\.dev\/push/);
  // Modular API only (no default export from messaging).
  assert.doesNotMatch(fcm, /messaging\(\)\.getToken|default.*getToken/);
});

test('AuthProvider + bootstrap wire login/logout/tap', () => {
  const auth = read('src/auth/AuthProvider.tsx');
  assert.match(auth, /syncPushOwnershipForUser/);
  assert.match(auth, /ensurePushUnregister\(\{\s*signal:/);
  const logoutIdx = auth.indexOf('const logout');
  const unregisterIdx = auth.indexOf('ensurePushUnregister', logoutIdx);
  const logoutSessionIdx = auth.indexOf('logoutSession', logoutIdx);
  assert.ok(unregisterIdx > logoutIdx);
  assert.ok(
    logoutSessionIdx > unregisterIdx,
    'push unregister before logoutSession'
  );
  const reg = read('src/push/pushRegistration.ts');
  assert.match(reg, /pushFcmToken|SecureKeys\.pushFcmToken/);
  const boot = read('src/push/PushNotificationBootstrap.tsx');
  assert.match(boot, /addNotificationResponseReceivedListener/);
  assert.match(boot, /hrefFromNotificationData/);
  const providers = read('src/providers/AppProviders.tsx');
  assert.match(providers, /PushNotificationBootstrap/);
});

test('token validation mirrors Django APNs reject', () => {
  assert.equal(isLikelyApnsDeviceToken('a'.repeat(64)), true);
  assert.equal(isLikelyApnsDeviceToken('dK3xYz:' + 'n'.repeat(140)), false);
  assert.equal(isRegisterableFcmToken('a'.repeat(64)), false);
  assert.equal(isRegisterableFcmToken('ExponentPushToken[abc]'), false);
  assert.equal(isRegisterableFcmToken('dK3xYz:' + 'n'.repeat(140)), true);
  assert.equal(isRegisterableFcmToken('fcm-token-user-a-device-1-long'), true);
});

test('push + device-once docs exist', () => {
  const doc = readFileSync(join(repo, 'docs/RN_PUSH.md'), 'utf8');
  assert.match(doc, /FCM registration token/);
  assert.match(doc, /@react-native-firebase\/messaging/);
  assert.match(doc, /未検証/);
  assert.match(doc, /com\.wasewase\.app\.rn/);
  assert.ok(existsSync(join(repo, 'docs/RN_DEVICE_VERIFY_ONCE.md')));
  assert.ok(existsSync(join(root, 'scripts/verify_iphone_once.sh')));
  assert.ok(existsSync(join(root, 'config/firebase/README.md')));
});

console.log('push seam verify OK');
