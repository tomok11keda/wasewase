import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const repo = join(root, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const readRepo = (rel) => readFileSync(join(repo, rel), 'utf8');

test('bundleIdentifier is com.wasewase.app.rn only', () => {
  const cfg = read('app.config.ts');
  assert.match(cfg, /bundleIdentifier:\s*'com\.wasewase\.app\.rn'/);
  assert.doesNotMatch(cfg, /bundleIdentifier:\s*'com\.wasewase\.app'/);
  assert.match(cfg, /package:\s*'com\.wasewase\.app\.rn'/);
  // Production App Store id must never appear as ios.bundleIdentifier value.
  assert.doesNotMatch(
    cfg,
    /ios:\s*\{[^}]*bundleIdentifier:\s*'com\.wasewase\.app'/s
  );
});

test('expo-dev-client is a dependency and a config plugin', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.ok(pkg.dependencies['expo-dev-client']);
  // SDK 58 uses 58.x packages — 6.x still ships RCTCxxBridge swizzles that
  // fail against React Native 0.88 (legacy arch symbols removed).
  assert.match(pkg.dependencies['expo-dev-client'], /^~?58\./);
  assert.doesNotMatch(pkg.dependencies['expo-dev-client'], /^~?6\./);
  const cfg = read('app.config.ts');
  assert.match(cfg, /'expo-dev-client'/);
  assert.match(cfg, /version:\s*'2\.0\.0'/);
  assert.doesNotMatch(cfg, /version:\s*'2\.0\.0-dev'/);
});

test('eas development profile is device Dev Client', () => {
  const eas = JSON.parse(read('eas.json'));
  assert.equal(eas.build.development.developmentClient, true);
  assert.equal(eas.build.development.distribution, 'internal');
  assert.equal(eas.build.development.ios.simulator, false);
  assert.equal(
    eas.build.production.env.EXPO_PUBLIC_ALLOW_LIVE_NETWORK,
    'false'
  );
  // Accidental production RN builds must not bake a live prod API URL.
  assert.equal(
    eas.build.production.env.EXPO_PUBLIC_API_BASE_URL,
    undefined
  );
  // No EAS Update channel until OTA is explicitly enabled.
  assert.equal(eas.build.development.channel, undefined);
  assert.equal(
    eas.build.development.env.EXPO_PUBLIC_EAS_PROJECT_ID,
    '3367bca4-a9ea-4131-8598-6a92bc6d2b62'
  );
});

test('OTA disabled and expo-updates not required for Dev Build', () => {
  const cfg = read('app.config.ts');
  assert.match(cfg, /updates:\s*\{[\s\S]*enabled:\s*false/);
  assert.match(cfg, /3367bca4-a9ea-4131-8598-6a92bc6d2b62/);
  assert.match(cfg, /ITSAppUsesNonExemptEncryption:\s*false/);
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.dependencies['expo-updates'], undefined);
});

test('deep link scheme is wasewase-dev', () => {
  const cfg = read('app.config.ts');
  assert.match(cfg, /scheme:\s*'wasewase-dev'/);
});

test('dev build docs and scripts exist', () => {
  assert.ok(existsSync(join(repo, 'docs/IPHONE_DEV_BUILD.md')));
  const doc = readRepo('docs/IPHONE_DEV_BUILD.md');
  assert.match(doc, /eas build --profile development --platform ios/);
  assert.match(doc, /eas device:create/);
  assert.match(doc, /eas login/);
  assert.match(doc, /com\.wasewase\.app\.rn/);
  assert.match(doc, /Associated Domains/);
  assert.match(doc, /expo-notifications/);
  assert.match(doc, /EXPO_PUBLIC_API_BASE_URL/);

  const pkg = JSON.parse(read('package.json'));
  assert.match(pkg.scripts['start:iphone-local'] || '', /--dev-client/);
  assert.match(pkg.scripts['start:iphone-local'] || '', /--lan/);
  assert.equal(
    pkg.scripts['dev:iphone:client'],
    'WASE_EXPO_MODE=client bash scripts/dev_iphone_api.sh'
  );

  const sh = read('scripts/dev_iphone_api.sh');
  assert.match(sh, /WASE_EXPO_MODE/);
  assert.match(sh, /expo start --dev-client --lan/);
  assert.match(sh, /expo start --go --lan/);
  assert.match(sh, /REFUSING/);
});

test('expo-notifications not silently required (gap is documented)', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.dependencies['expo-notifications'], undefined);
  const cfg = read('app.config.ts');
  // Documented as a gap in comments / docs — must not be a real plugin entry.
  assert.match(cfg, /expo-notifications/);
  assert.doesNotMatch(cfg, /['"]expo-notifications['"]/);
});

console.log('dev build verify OK');
