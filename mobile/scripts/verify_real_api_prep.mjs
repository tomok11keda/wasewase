import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const repo = join(root, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

test('real API smoke script blocks production hosts', () => {
  const src = read('scripts/smoke_real_api.mjs');
  assert.match(src, /wasewase\.onrender\.com/);
  assert.match(src, /REAL_API_SMOKE_OK/);
  assert.match(src, /native\/auth\/login/);
  assert.match(src, /native\/auth\/refresh/);
  assert.match(src, /RELOGIN/);
  assert.match(src, /COMPOSE/);
  assert.match(src, /実機待ち/);
});

test('iphone django helper prefers phase5/phase4 tips', () => {
  const sh = read('scripts/run_local_django_for_iphone.sh');
  assert.match(sh, /rn-phase5|rn-phase4|rn-phase3/);
  assert.match(sh, /WASE_NATIVE_JWT_AUTH_ENABLED=1/);
  assert.match(sh, /0\.0\.0\.0:8000/);
  assert.match(sh, /prepare_iphone_dev_db/);
});

test('docs and eas keep production live network off by default', () => {
  assert.ok(existsSync(join(repo, 'docs/IPHONE_REAL_API.md')));
  assert.ok(existsSync(join(repo, 'docs/IPHONE_DEVICE_VALIDATION.md')));
  const eas = JSON.parse(read('eas.json'));
  assert.equal(eas.build.production.env.EXPO_PUBLIC_ALLOW_LIVE_NETWORK, 'false');
  assert.ok(eas.build.development.developmentClient);
});

console.log('real api prep verify OK');
