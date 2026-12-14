/**
 * Phase 0 scaffold sanity checks (no Expo runtime required).
 */
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

test('five tab routes match production parity', () => {
  for (const name of [
    'index.tsx',
    'discover.tsx',
    'timetable.tsx',
    'courses.tsx',
    'flea.tsx',
  ]) {
    assert.ok(existsSync(join(root, 'app/(tabs)', name)), name);
  }
  assert.equal(existsSync(join(root, 'app/(tabs)/coupons.tsx')), false);
  assert.equal(existsSync(join(root, 'app/(tabs)/two.tsx')), false);
  const layout = read('app/(tabs)/_layout.tsx');
  assert.match(layout, /name="flea"/);
  assert.match(layout, /title: 'フリマ'/);
  assert.doesNotMatch(layout, /name="coupons"/);
});

test('live network stays disabled in api config defaults', () => {
  const src = read('src/api/config.ts');
  assert.match(src, /EXPO_PUBLIC_ALLOW_LIVE_NETWORK/);
  assert.match(src, /envFlag\('EXPO_PUBLIC_ALLOW_LIVE_NETWORK',\s*false\)/);
  assert.match(src, /authMode:\s*'token'/);
  assert.match(src, /envFlag\('EXPO_PUBLIC_USE_NATIVE_AUTH_MOCK',\s*true\)/);
  assert.match(src, /wasewase\.onrender\.com/);
});

test('home uses infinite FlashList timeline', () => {
  const home = read('app/(tabs)/index.tsx');
  assert.match(home, /fetchHomeTimeline/);
  assert.match(home, /FlashList/);
  assert.match(home, /useInfiniteQuery/);
  assert.match(home, /dedupeTimelinePosts/);
  assert.match(read('app/(tabs)/_layout.tsx'), /freezeOnBlur:\s*true/);
  assert.match(read('app/(tabs)/discover.tsx'), /fetchSearch/);
  assert.ok(existsSync(join(root, 'src/api/timeline.ts')));
  assert.ok(existsSync(join(root, 'src/api/timelineTypes.ts')));
  assert.ok(existsSync(join(root, 'components/FeedSkeleton.tsx')));
});

test('query provider and secure storage seams exist', () => {
  assert.ok(existsSync(join(root, 'src/providers/AppProviders.tsx')));
  assert.ok(existsSync(join(root, 'src/api/secureStorage.ts')));
  assert.ok(existsSync(join(root, 'src/api/client.ts')));
  assert.match(read('app/_layout.tsx'), /AppProviders/);
});

test('app identity defaults to .rn; production variant can select store id', () => {
  const cfg = read('app.config.ts');
  assert.match(cfg, /com\.wasewase\.app\.rn/);
  assert.match(cfg, /bundleIdForVariant|resolveReleaseVariant/);
  assert.match(cfg, /schemeForVariant/);
  const release = read('config/releaseVariant.cjs');
  assert.match(release, /BUNDLE_DEV = 'com\.wasewase\.app\.rn'/);
  assert.match(release, /BUNDLE_PROD = 'com\.wasewase\.app'/);
});

console.log('scaffold verify OK');
