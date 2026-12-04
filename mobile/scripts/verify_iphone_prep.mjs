import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

test('dev bundle id is .rn not production', () => {
  const cfg = read('app.config.ts');
  assert.match(cfg, /com\.wasewase\.app\.rn/);
  assert.doesNotMatch(cfg, /bundleIdentifier:\s*'com\.wasewase\.app'/);
  assert.match(cfg, /NSAllowsLocalNetworking:\s*true/);
  assert.match(cfg, /NSAllowsArbitraryLoads:\s*false/);
  assert.match(cfg, /expo-dev-client/);
});

test('eas profiles exist and production keeps live network off', () => {
  const eas = JSON.parse(read('eas.json'));
  assert.ok(eas.build.development.developmentClient);
  assert.equal(eas.build.production.env.EXPO_PUBLIC_ALLOW_LIVE_NETWORK, 'false');
  assert.ok(eas.build.development.channel);
  assert.ok(eas.build.preview.channel);
  assert.ok(eas.build.production.channel);
});

test('static app.json removed in favor of app.config.ts', () => {
  assert.equal(existsSync(join(root, 'app.json')), false);
  assert.ok(existsSync(join(root, 'app.config.ts')));
});

test('dev diagnostics and local django helper exist', () => {
  assert.ok(existsSync(join(root, 'src/dev/DevDiagnostics.tsx')));
  assert.ok(existsSync(join(root, 'scripts/run_local_django_for_iphone.sh')));
  assert.match(read('app/(tabs)/index.tsx'), /DevDiagnostics/);
});

test('expo go mock scripts force --go and keep live network off', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.match(pkg.scripts['start:go'] || '', /expo start --go/);
  assert.match(pkg.scripts['start:go'] || '', /EXPO_PUBLIC_USE_NATIVE_AUTH_MOCK=true/);
  assert.match(pkg.scripts['start:go'] || '', /EXPO_PUBLIC_ALLOW_LIVE_NETWORK=false/);
  assert.match(pkg.scripts['start:go:tunnel'] || '', /--tunnel/);
});

console.log('iphone prep verify OK');
