/**
 * Release variant gates: development=.rn, production=com.wasewase.app.
 * Never dumps Firebase file contents.
 */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

const release = require(join(root, 'config/releaseVariant.cjs'));
const match = require(join(root, 'config/firebase/firebaseBundleMatch.cjs'));
const present = require(join(root, 'config/firebase/present.cjs'));

test('variant resolution ignores CHANNEL-only .env.local style env', () => {
  assert.equal(
    release.resolveReleaseVariant({ EXPO_PUBLIC_CHANNEL: 'production' }),
    'development'
  );
  assert.equal(
    release.resolveReleaseVariant({ EAS_BUILD_PROFILE: 'production' }),
    'production'
  );
  assert.equal(
    release.resolveReleaseVariant({ WASE_RELEASE_VARIANT: 'production' }),
    'production'
  );
  assert.equal(release.resolveReleaseVariant({}), 'development');
});

test('bundle ids and production API allowlist', () => {
  assert.equal(release.bundleIdForVariant('development'), 'com.wasewase.app.rn');
  assert.equal(release.bundleIdForVariant('production'), 'com.wasewase.app');
  assert.equal(
    release.assertProductionApiBase('https://wasewase.onrender.com'),
    'https://wasewase.onrender.com'
  );
  assert.throws(() => release.assertProductionApiBase('http://127.0.0.1:8000'));
  assert.throws(() => release.assertProductionApiBase('https://evil.example'));
  assert.throws(() =>
    release.assertProductionApiBase('https://wasewase.onrender.com/app/')
  );
});

test('Firebase bundle match accepts matching plist and rejects mismatch', () => {
  const tmp = join(root, '.tmp-firebase-bundle-match');
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true });
  const good = join(tmp, 'good.plist');
  const bad = join(tmp, 'bad.plist');
  writeFileSync(
    good,
    `<?xml version="1.0"?>\n<plist><dict><key>BUNDLE_ID</key><string>com.wasewase.app</string></dict></plist>\n`
  );
  writeFileSync(
    bad,
    `<?xml version="1.0"?>\n<plist><dict><key>BUNDLE_ID</key><string>com.wasewase.app.rn</string></dict></plist>\n`
  );
  assert.doesNotThrow(() =>
    match.assertFirebaseMatchesBundle({
      iosPath: good,
      expectedBundleId: 'com.wasewase.app',
      requirePresent: true,
    })
  );
  assert.throws(() =>
    match.assertFirebaseMatchesBundle({
      iosPath: bad,
      expectedBundleId: 'com.wasewase.app',
      requirePresent: true,
    })
  );
  rmSync(tmp, { recursive: true, force: true });
});

test('app.config and eas.json wire both variants', () => {
  const cfg = read('app.config.ts');
  assert.match(cfg, /resolveReleaseVariant/);
  assert.match(cfg, /com\.wasewase\.app\.rn/);
  assert.match(cfg, /bundleIdForVariant/);
  assert.match(cfg, /assertFirebaseMatchesBundle/);
  assert.match(cfg, /EXPO_PUBLIC_API_BASE_URL/);
  assert.match(cfg, /productionApiBaseFromEnv|PRODUCTION_API/);
  assert.match(cfg, /aps-environment': isProduction \? 'production'/);
  assert.match(cfg, /expo-dev-client/);

  const eas = JSON.parse(read('eas.json'));
  assert.equal(eas.build.development.env.WASE_RELEASE_VARIANT, 'development');
  assert.equal(eas.build.production.env.WASE_RELEASE_VARIANT, 'production');
  assert.equal(eas.build.production.distribution, 'store');
  assert.equal(eas.build.production.env.EXPO_PUBLIC_ALLOW_LIVE_NETWORK, 'true');
  assert.equal(
    eas.build.production.env.EXPO_PUBLIC_PRODUCTION_API_BASE_URL,
    'https://wasewase.onrender.com'
  );
  assert.equal(eas.build.development.developmentClient, true);
  assert.equal(eas.build.production.developmentClient, undefined);
});

test('production iOS keeps manual numbering for dynamic app.config.ts', () => {
  const { cli, build } = JSON.parse(read('eas.json'));
  assert.equal(cli.appVersionSource, 'local');
  assert.equal(build.production.autoIncrement, undefined);
  assert.equal(build.production.ios?.autoIncrement, false);
  assert.equal(build.production.env.EAS_BUILD_NUMBER, undefined);
  assert.equal(build.production.ios?.env?.EAS_BUILD_NUMBER, undefined);
  assert.match(read('app.config.ts'), /buildNumber:\s*process\.env\.EAS_BUILD_NUMBER\s*\|\|/);
});

test('present.cjs resolves production paths under production/', () => {
  const prod = present.resolveFor({ EAS_BUILD_PROFILE: 'production' });
  assert.equal(prod.variant, 'production');
  // Without files, resolveIosPath may be null; pathsForVariant still points at production/.
  const prodPaths = present.pathsForVariant('production');
  assert.match(prodPaths.iosRel, /production\/GoogleService-Info\.plist/);
  const dev = present.resolveFor({ EAS_BUILD_PROFILE: 'development' });
  assert.equal(dev.variant, 'development');
  const devPaths = present.pathsForVariant('development');
  assert.equal(devPaths.iosRel, './config/firebase/GoogleService-Info.plist');
});

test('runtime config allows prod hosts only on production variant', async () => {
  const { createRequire } = await import('node:module');
  const req = createRequire(import.meta.url);
  // Load via existing native transport style — inline transpile not needed; use vm load pattern from verify_native_transport
  const ts = await import('typescript');
  const vm = await import('node:vm');
  const source = readFileSync(new URL('../src/api/config.ts', import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  function loadExtra(extra) {
    const module = { exports: {} };
    vm.runInNewContext(
      outputText,
      {
        module,
        exports: module.exports,
        process: { env: {} },
        require(name) {
          assert.equal(name, 'expo-constants');
          return { __esModule: true, default: { expoConfig: { extra } } };
        },
      },
      { filename: 'config.ts' }
    );
    return module.exports;
  }
  const prod = loadExtra({
    releaseVariant: 'production',
    apiBaseUrl: 'https://wasewase.onrender.com',
    allowLiveNetwork: true,
    useNativeAuthMock: false,
    isDevChannel: false,
    bundleIdentifier: 'com.wasewase.app',
  });
  assert.doesNotThrow(() =>
    prod.assertLiveNetworkAllowed('wasewase.onrender.com')
  );
  assert.throws(() => prod.assertLiveNetworkAllowed('127.0.0.1'));
  assert.throws(() => prod.assertLiveNetworkAllowed('dev-mac.tail-example.ts.net'));

  const dev = loadExtra({
    releaseVariant: 'development',
    apiBaseUrl: 'http://127.0.0.1:8000',
    allowLiveNetwork: true,
    useNativeAuthMock: false,
    isDevChannel: true,
    bundleIdentifier: 'com.wasewase.app.rn',
  });
  assert.doesNotThrow(() => dev.assertLiveNetworkAllowed('127.0.0.1'));
  assert.throws(() =>
    dev.assertLiveNetworkAllowed('wasewase.onrender.com'),
    /production/
  );
});

test('docs and prebuild script exist', () => {
  assert.ok(existsSync(join(root, '..', 'docs/RN_RELEASE_VARIANTS.md')));
  const pkg = JSON.parse(read('package.json'));
  assert.match(pkg.scripts['verify:release-variant'] || '', /verify_release_variant/);
});

console.log('release variants verify OK');
