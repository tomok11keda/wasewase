/**
 * Structural gate for Push E2E tooling — does not claim device delivery success.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const mobileRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(mobileRoot, '..');

function read(rel, root = repoRoot) {
  return fs.readFileSync(path.join(root, rel), 'utf8');
}

test('RN registers FCM only — not Expo Push Token API', () => {
  const reg = read('mobile/src/push/pushRegistration.ts');
  const fcm = read('mobile/src/push/fcmToken.ts');
  assert.doesNotMatch(reg, /getExpoPushTokenAsync/);
  assert.doesNotMatch(fcm, /getExpoPushTokenAsync/);
  assert.match(fcm, /getToken/);
  assert.match(fcm, /@react-native-firebase\/messaging/);
  assert.match(read('mobile/src/push/tokenValidation.ts'), /isExpoPushToken/);
});

test('logout unregisters; bootstrap wires tap + auth register', () => {
  const auth = read('mobile/src/auth/AuthProvider.tsx');
  assert.match(auth, /ensurePushUnregister\(\{\s*signal:/);
  assert.match(auth, /push_unregister_timeout|AbortController/);
  const logoutIdx = auth.indexOf('const logout');
  const unregisterIdx = auth.indexOf('ensurePushUnregister', logoutIdx);
  const logoutSessionIdx = auth.indexOf('logoutSession', logoutIdx);
  const clearIdx = auth.indexOf('await clearTokens()', logoutIdx);
  assert.ok(logoutIdx >= 0 && unregisterIdx > logoutIdx);
  assert.ok(
    logoutSessionIdx > unregisterIdx,
    'DELETE push-token must run before logoutSession (refresh revoke)'
  );
  assert.ok(clearIdx > unregisterIdx, 'unregister must run before clearTokens');
  assert.ok(
    clearIdx > logoutSessionIdx,
    'clearTokens must run after logoutSession'
  );
  const boot = read('mobile/src/push/PushNotificationBootstrap.tsx');
  assert.match(boot, /addNotificationResponseReceivedListener/);
  assert.match(boot, /syncPushOwnershipForUser/);
  assert.match(boot, /getLastNotificationResponseAsync/);
});

test('logout unregister is bounded and best-effort', () => {
  const auth = read('mobile/src/auth/AuthProvider.tsx');
  assert.match(auth, /4000/);
  assert.match(auth, /clearTimeout\(unregisterTimer\)/);
  assert.match(auth, /Best-effort unregister/);
  const reg = read('mobile/src/push/pushRegistration.ts');
  assert.match(reg, /signal\?: AbortSignal/);
  assert.match(reg, /SecureKeys\.pushFcmToken|pushFcmToken/);
  assert.match(reg, /loadPersistedRegisteredToken|secureGet/);
  const api = read('mobile/src/api/pushToken.ts');
  assert.match(api, /signal: options\?\.signal/);
  const keys = read('mobile/src/api/secureStorage.ts');
  assert.match(keys, /pushFcmToken/);
});

test('Django push API + Cap-compatible contract retained', () => {
  const api = read('mobile/src/api/pushToken.ts');
  assert.match(api, /\/api\/push-token\//);
  assert.match(api, /method:\s*'POST'/);
  assert.match(api, /method:\s*'DELETE'/);
  const services = read('app/push_services.py');
  assert.match(services, /is_likely_apns_device_token/);
  assert.match(services, /firebase_admin/);
  assert.match(services, /deliver_push_to_user/);
});

test('dev push probe refuses production context', () => {
  const cmd = read('app/management/commands/send_dev_push_probe.py');
  const safety = read('app/dev_push_safety.py');
  assert.match(cmd, /assert_isolated_dev_push_context/);
  assert.match(safety, /DJANGO_DEBUG must be on/);
  assert.match(safety, /DATABASE_URL/);
  assert.match(safety, /RENDER_EXTERNAL_HOSTNAME/);
  assert.match(safety, /iphone-dev/);
  assert.match(safety, /postgresql|postgres/);
  assert.match(cmd, /DEFAULT_ALLOWLIST|demo@waseda\.jp/);
  assert.match(cmd, /DRY_RUN/);
  assert.match(cmd, /ISOLATED_SQLITE/);
  assert.match(cmd, /_token_prefix/);
  assert.doesNotMatch(cmd, /print\(.*token\)/);
});

test('DEBUG-only tunnel host suffixes — no production wildcard', () => {
  const settings = read('wasewase/settings.py');
  assert.match(settings, /WASE_DEV_TUNNEL_HOSTS/);
  assert.match(settings, /\.trycloudflare\.com/);
  assert.match(settings, /本番では DJANGO_ALLOWED_HOSTS=\* は許可されません/);
  assert.match(settings, /if DEBUG and env\.bool\("WASE_DEV_TUNNEL_HOSTS"/);
});

test('iphone API script auto-tunnels + cleanup + prod refuse', () => {
  const sh = read('mobile/scripts/dev_iphone_api.sh');
  assert.match(sh, /WASE_START_API_TUNNEL/);
  assert.match(sh, /WASE_DEV_TUNNEL_HOSTS/);
  assert.match(sh, /cloudflared/);
  assert.match(sh, /REFUSING production/);
  assert.match(sh, /trap cleanup_on_exit/);
  assert.match(sh, /stop_pidfile cloudflared/);
  assert.match(sh, /FIREBASE_CREDENTIALS_PATH/);
  assert.match(sh, /wait_public_api_or_die|wait_public_api_health/);
  assert.match(sh, /API_EDGE_OR_DOWN|refusing Expo/);
  assert.match(sh, /502\|503\|504/);
  assert.match(sh, /seed login/);
  const stop = read('mobile/scripts/stop_iphone_dev.sh');
  assert.match(stop, /cloudflared/);
  assert.match(stop, /django/);
  assert.match(stop, /iphone-api-base\.url/);
});

test('verify:iphone:once documents push E2E without claiming delivery', () => {
  const once = read('mobile/scripts/verify_iphone_once.sh');
  assert.match(once, /Push permission/);
  assert.match(once, /WASE_START_API_TUNNEL|trycloudflare|WASE_API_PUBLIC_BASE/);
  const pkg = JSON.parse(read('mobile/package.json'));
  assert.equal(typeof pkg.scripts['verify:push:e2e'], 'string');
  assert.equal(typeof pkg.scripts['verify:push:delivery'], 'string');
  assert.equal(typeof pkg.scripts['doctor:push'], 'string');
  assert.equal(typeof pkg.scripts['probe:push:send'], 'string');
  assert.equal(typeof pkg.scripts['stop:iphone:dev'], 'string');
});

test('delivery once script refuses prod and never dumps secrets', () => {
  const sh = read('mobile/scripts/verify_push_delivery_once.sh');
  assert.match(sh, /REFUSING: DATABASE_URL/);
  assert.match(sh, /postgres:\/\/\*|postgresql:\/\//);
  assert.match(sh, /iphone-dev/);
  assert.match(sh, /wasewase\.onrender\.com/);
  assert.match(sh, /send_dev_push_probe|probe:push/);
  assert.match(sh, /contents not printed|no secrets/i);
  assert.doesNotMatch(sh, /print\(.*FIREBASE_CREDENTIALS_JSON/);
  const diag = read('mobile/src/dev/DevDiagnostics.tsx');
  assert.match(diag, /pushFcmPrefix|getLastRegisteredPushToken/);
  assert.match(diag, /slice\(0,\s*8\)/);
});

test('E2E docs exist and mark device items as 実機未検証', () => {
  const doc = read('docs/RN_PUSH_E2E.md');
  assert.match(doc, /実機未検証/);
  assert.match(doc, /send_dev_push_probe/);
  assert.match(doc, /NO-GO|GO\/NO-GO/);
  assert.match(doc, /FIREBASE_CREDENTIALS/);
  assert.doesNotMatch(doc, /配送成功しました/);
});
