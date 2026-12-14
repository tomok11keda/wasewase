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
  assert.match(src, /AUTH_RELOGIN|RELOGIN/);
  assert.match(src, /HOME_COMPOSE|COMPOSE/);
  assert.match(src, /CALENDAR_CREATE/);
  assert.match(src, /TIMETABLE_SAVE/);
  assert.match(src, /AUTH_LOGIN_BAD_PASSWORD/);
  assert.match(src, /実機待ち/);
  assert.match(src, /trycloudflare|ALLOW_DEV_TUNNEL/);
});

test('api config allowlists optional ephemeral Django tunnels only', () => {
  const cfg = read('src/api/config.ts');
  assert.match(cfg, /EXPO_PUBLIC_ALLOW_DEV_TUNNEL_API/);
  assert.match(cfg, /trycloudflare\.com/);
  assert.match(cfg, /wasewase\.onrender\.com/);
});

test('live flea createListing requires image before multipart POST', () => {
  const flea = read('src/api/flea.ts');
  assert.match(flea, /画像は必須|validation_failed/);
  assert.match(flea, /if \(!input\.image\?\.uri\)/);
});

test('dev seed includes a course offering for discover smoke', () => {
  const seed = readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), '../../scripts/seed_dev_synthetic_data.py'),
    'utf8'
  );
  assert.match(seed, /CourseOffering/);
  assert.match(seed, /CourseReview/);
  assert.match(seed, /COURSE_OFFERING_ID/);
  assert.match(seed, /ミクロ経済学入門/);
  assert.match(seed, /join_course_talk/);
  assert.match(seed, /seed-flea|FLEA_CATALOG/);
});

test('verify:iphone:once documents tunnel vs API', () => {
  const once = read('scripts/verify_iphone_once.sh');
  assert.match(once, /WASE_EXPO_TUNNEL/);
  assert.match(once, /WASE_API_PUBLIC_BASE/);
  assert.match(once, /Tunnel only carries Metro|Metro \(JS\/HMR\) only|Metro TUNNEL/i);
});

test('iphone django helper prefers phase5/phase4 tips', () => {
  const sh = read('scripts/run_local_django_for_iphone.sh');
  assert.match(sh, /rn-phase5|rn-phase4|rn-phase3/);
  assert.match(sh, /WASE_NATIVE_JWT_AUTH_ENABLED=1/);
  assert.match(sh, /0\.0\.0\.0:8000/);
  assert.match(sh, /prepare_iphone_dev_db/);
});

test('docs exist; production EAS allows only formal prod API host', () => {
  assert.ok(existsSync(join(repo, 'docs/IPHONE_REAL_API.md')));
  assert.ok(existsSync(join(repo, 'docs/IPHONE_DEVICE_VALIDATION.md')));
  const eas = JSON.parse(read('eas.json'));
  assert.equal(eas.build.production.env.EXPO_PUBLIC_ALLOW_LIVE_NETWORK, 'true');
  assert.equal(
    eas.build.production.env.EXPO_PUBLIC_PRODUCTION_API_BASE_URL,
    'https://wasewase.onrender.com'
  );
  assert.ok(eas.build.development.developmentClient);
  const cfg = read('src/api/config.ts');
  assert.match(cfg, /isProductionRelease/);
  assert.match(cfg, /Production release refuses/);
});

console.log('real api prep verify OK');
