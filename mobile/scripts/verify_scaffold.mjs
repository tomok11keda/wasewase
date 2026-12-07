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

test('five tab routes exist', () => {
  for (const name of [
    'index.tsx',
    'discover.tsx',
    'timetable.tsx',
    'courses.tsx',
    'coupons.tsx',
  ]) {
    assert.ok(existsSync(join(root, 'app/(tabs)', name)), name);
  }
  assert.equal(existsSync(join(root, 'app/(tabs)/two.tsx')), false);
});

test('live network stays disabled in api config', () => {
  const src = read('src/api/config.ts');
  assert.match(src, /allowLiveNetwork:\s*false/);
  assert.match(src, /authMode:\s*'token'/);
  assert.match(src, /useNativeAuthMock:\s*true/);
});

test('home and discover use mock repositories', () => {
  assert.match(read('app/(tabs)/index.tsx'), /fetchHomeTimeline/);
  assert.match(read('app/(tabs)/index.tsx'), /FlashList/);
  assert.match(read('app/(tabs)/discover.tsx'), /fetchMockDiscover/);
  assert.match(read('src/mocks/homeFeed.ts'), /モック/);
  assert.ok(existsSync(join(root, 'src/api/timeline.ts')));
});

test('query provider and secure storage seams exist', () => {
  assert.ok(existsSync(join(root, 'src/providers/AppProviders.tsx')));
  assert.ok(existsSync(join(root, 'src/api/secureStorage.ts')));
  assert.ok(existsSync(join(root, 'src/api/client.ts')));
  assert.match(read('app/_layout.tsx'), /AppProviders/);
});

test('app identity uses rn suffix to avoid Capacitor collision', () => {
  const app = JSON.parse(read('app.json'));
  assert.equal(app.expo.ios.bundleIdentifier, 'com.wasewase.app.rn');
  assert.equal(app.expo.android.package, 'com.wasewase.app.rn');
  assert.equal(app.expo.scheme, 'wasewase');
});

console.log('scaffold verify OK');
