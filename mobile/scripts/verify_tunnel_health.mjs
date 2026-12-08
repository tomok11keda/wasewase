/**
 * Structural checks for iPhone API tunnel health gating (502 harden).
 * Behavioral cases live in scripts/lib/test_wait_public_api_health.py.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const repo = join(root, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const helper = join(root, 'scripts/lib/wait_public_api_health.py');
const helperTest = join(root, 'scripts/lib/test_wait_public_api_health.py');

test('dev_iphone_api refuses Expo on edge 502 and gates tunnel health', () => {
  const sh = read('scripts/dev_iphone_api.sh');
  assert.match(sh, /wait_public_api_or_die/);
  assert.match(sh, /wait_public_api_health\.py/);
  assert.match(sh, /API_EDGE_OR_DOWN|refusing Expo/);
  assert.match(sh, /assert_env_local_matches_api_base/);
  assert.match(sh, /502\|503\|504/);
  assert.match(sh, /seed login/);
  assert.match(sh, /RECOVERY:.*stop:iphone:dev/);
  assert.match(sh, /iphone-api-base\.url/);
  assert.match(sh, /EXPO_ENV_OK EXPO_PUBLIC_API_BASE_URL/);
  assert.doesNotMatch(
    sh,
    /CODE" == "000"[\s\S]{0,80}IPHONE_READY=0[\s\S]{0,80}else[\s\S]{0,80}IPHONE_READY=1/
  );
  assert.match(sh, /wasewase\.onrender\.com/);
});

test('stop_iphone_dev clears stale tunnel marker and preserves sqlite', () => {
  const stop = read('scripts/stop_iphone_dev.sh');
  assert.match(stop, /iphone-api-base\.url/);
  assert.match(stop, /sqlite\/FCM data preserved|Does NOT delete/);
  assert.match(stop, /cloudflared/);
  assert.doesNotMatch(stop, /rm -f .*iphone-dev\.sqlite3/);
});

test('health helper refuses production hosts', () => {
  const r = spawnSync(
    'python3',
    [helper, '--base', 'https://wasewase.onrender.com', '--timeout-sec', '1'],
    { encoding: 'utf8' }
  );
  assert.notEqual(r.status, 0);
  assert.match(r.stderr + r.stdout, /REFUSING production|production API/);
});

test('health helper times out on unreachable local port without claiming success', () => {
  const r = spawnSync(
    'python3',
    [
      helper,
      '--base',
      'http://127.0.0.1:9',
      '--timeout-sec',
      '1.5',
      '--interval-sec',
      '0.3',
      '--request-timeout-sec',
      '0.4',
      '--no-require-seed-login',
    ],
    { encoding: 'utf8' }
  );
  assert.notEqual(r.status, 0);
  const payload = JSON.parse(r.stdout.trim().split('\n').at(-1));
  assert.equal(payload.ok, false);
  assert.equal(payload.edge_or_down, true);
});

test('python behavioral suite for origin/seed/502 gating', () => {
  assert.ok(existsSync(helperTest));
  const r = spawnSync('python3', [helperTest], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /OK 5\/5/);
  assert.doesNotMatch(r.stdout, /SECRET_ACCESS_TOKEN|SECRET_REFRESH_TOKEN/);
});

test('push e2e / once docs mention tunnel recovery', () => {
  const doc = readFileSync(join(repo, 'docs/RN_DEVICE_VERIFY_ONCE.md'), 'utf8');
  assert.match(doc, /502/);
  assert.match(doc, /stop:iphone:dev/);
  assert.match(doc, /WASE_START_API_TUNNEL=1/);
});

console.log('tunnel health verify OK');
