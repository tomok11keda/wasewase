import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const repo = join(root, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const readRepo = (rel) => readFileSync(join(repo, rel), 'utf8');

test('development default Bundle ID remains .rn; production selects store id', () => {
  const cfg = read('app.config.ts');
  assert.match(cfg, /com\.wasewase\.app\.rn/);
  assert.match(cfg, /bundleIdForVariant/);
  assert.match(cfg, /resolveReleaseVariant/);
  // Must not hard-code store Bundle ID as the only ios.bundleIdentifier literal.
  assert.match(cfg, /bundleIdentifier,/);
});

test('expo-dev-client is a dependency; production variant omits the plugin', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.ok(pkg.dependencies['expo-dev-client']);
  assert.match(pkg.dependencies['expo-dev-client'], /^~?58\./);
  assert.doesNotMatch(pkg.dependencies['expo-dev-client'], /^~?6\./);
  const cfg = read('app.config.ts');
  assert.match(cfg, /expo-dev-client/);
  assert.match(cfg, /isProduction \? \[\]/);
  assert.match(cfg, /version:\s*'2\.0\.0'/);
  assert.doesNotMatch(cfg, /version:\s*'2\.0\.0-dev'/);
});

test('eas development profile is device Dev Client; production is store', () => {
  const eas = JSON.parse(read('eas.json'));
  assert.equal(eas.build.development.developmentClient, true);
  assert.equal(eas.build.development.distribution, 'internal');
  assert.equal(eas.build.development.ios.simulator, false);
  assert.equal(eas.build.development.env.WASE_RELEASE_VARIANT, 'development');
  assert.equal(eas.build.production.distribution, 'store');
  assert.equal(eas.build.production.env.WASE_RELEASE_VARIANT, 'production');
  assert.equal(eas.build.production.env.EXPO_PUBLIC_ALLOW_LIVE_NETWORK, 'true');
  assert.equal(
    eas.build.production.env.EXPO_PUBLIC_PRODUCTION_API_BASE_URL,
    'https://wasewase.onrender.com'
  );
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

test('deep link schemes cover Dev and store variants', () => {
  const cfg = read('app.config.ts');
  assert.match(cfg, /schemeForVariant/);
  const release = read('config/releaseVariant.cjs');
  assert.match(release, /wasewase-dev/);
  assert.match(release, /['"]wasewase['"]/);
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

test('expo-notifications + RNFirebase required for RN push (rebuild Dev Build)', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.match(pkg.dependencies['expo-notifications'], /^~?58\./);
  assert.ok(pkg.dependencies['@react-native-firebase/messaging']);
  const cfg = read('app.config.ts');
  assert.match(cfg, /'expo-notifications'/);
  assert.match(cfg, /@react-native-firebase\/messaging/);
  assert.ok(existsSync(join(repo, 'docs/RN_PUSH.md')));
  assert.ok(existsSync(join(repo, 'docs/RN_DEVICE_VERIFY_ONCE.md')));
});

console.log('dev build verify OK');
