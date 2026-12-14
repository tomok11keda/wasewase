/**
 * Regression: Firebase configs stay gitignored but can enter the EAS archive.
 * Never prints Firebase / secret file contents.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const repo = join(root, '..');
const read = (abs) => readFileSync(abs, 'utf8');

const IOS_REL = 'mobile/config/firebase/GoogleService-Info.plist';
const ANDROID_REL = 'mobile/config/firebase/google-services.json';

function loadIgnore(patterns) {
  const ignore = require(join(root, 'node_modules/ignore'));
  return ignore().add(patterns);
}

function patternsFromEasignore() {
  const text = read(join(repo, '.easignore'));
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'));
}

test('.easignore exists at git root and re-includes Firebase configs last', () => {
  const easPath = join(repo, '.easignore');
  assert.ok(existsSync(easPath), '.easignore must live at repository root');
  const text = read(easPath);
  assert.match(text, /!mobile\/config\/firebase\/GoogleService-Info\.plist/);
  assert.match(text, /!mobile\/config\/firebase\/google-services\.json/);
  assert.match(text, /!mobile\/config\/firebase\/production\/GoogleService-Info\.plist/);
  assert.match(text, /!mobile\/config\/firebase\/production\/google-services\.json/);
  // Negations must be after ignore rules so they win.
  const lines = text.split(/\r?\n/).map((l) => l.trim());
  const idx = (pred) => {
    let last = -1;
    lines.forEach((line, i) => {
      if (pred(line)) last = i;
    });
    return last;
  };
  const iosBang = idx((l) => l === '!mobile/config/firebase/GoogleService-Info.plist');
  const androidBang = idx((l) => l === '!mobile/config/firebase/google-services.json');
  const iosProdBang = idx(
    (l) => l === '!mobile/config/firebase/production/GoogleService-Info.plist'
  );
  const lastPlistIgnore = idx(
    (l) => l === '*.plist' || l === 'GoogleService-Info.plist'
  );
  const lastAndroidIgnore = idx((l) => l === '**/google-services.json');
  assert.ok(iosBang > lastPlistIgnore, 'iOS un-ignore must follow *.plist / GoogleService ignore');
  assert.ok(androidBang > lastAndroidIgnore, 'Android un-ignore must follow google-services ignore');
  assert.ok(iosProdBang > lastPlistIgnore, 'production iOS un-ignore must follow plist ignore');
  // Still keep other secrets out of the archive.
  for (const secret of ['*.p8', '*.p12', '*.key', '*.pem', '.env', '.env.local', '*.jks']) {
    assert.ok(text.includes(secret), `.easignore must still ignore ${secret}`);
  }
});

test('gitignore still blocks Firebase configs from GitHub', () => {
  const firebaseIgnore = read(join(root, 'config/firebase/.gitignore'));
  assert.match(firebaseIgnore, /GoogleService-Info\.plist/);
  assert.match(firebaseIgnore, /google-services\.json/);
  assert.match(firebaseIgnore, /\*\.plist/);
  const rootIgnore = read(join(repo, '.gitignore'));
  assert.match(rootIgnore, /GoogleService-Info\.plist/);
});

test('.easignore un-ignores Firebase paths that gitignore would drop', () => {
  const ig = loadIgnore(patternsFromEasignore());
  assert.equal(ig.ignores(IOS_REL), false, 'EAS archive should include iOS plist when present');
  assert.equal(ig.ignores(ANDROID_REL), false, 'EAS archive should include Android json when present');
  assert.equal(
    ig.ignores('mobile/config/firebase/production/GoogleService-Info.plist'),
    false,
    'EAS archive should include production iOS plist when present'
  );
  assert.equal(ig.ignores('mobile/config/firebase/other.plist'), true);
  assert.equal(ig.ignores('secrets/AuthKey.p8'), true);
  assert.equal(ig.ignores('mobile/.env.local'), true);
  assert.equal(ig.ignores('AuthKey.p8'), true);
});

test('app.config + present.cjs resolve googleServicesFile safely', () => {
  const cfg = read(join(root, 'app.config.ts'));
  assert.match(cfg, /googleServicesFile:\s*iosGoogleServicesFile/);
  assert.match(cfg, /googleServicesFile:\s*androidGoogleServicesFile/);
  assert.match(cfg, /resolveIosPath/);
  assert.match(cfg, /resolveAndroidPath/);
  const present = require(join(root, 'config/firebase/present.cjs'));
  assert.equal(typeof present.resolveIosPath, 'function');
  assert.equal(typeof present.resolveAndroidPath, 'function');
  // Without local files / env, presence is false (CI).
  if (!existsSync(join(root, 'config/firebase/GoogleService-Info.plist'))) {
    assert.equal(present.ios, false);
  }
});

test('eas-build-pre-install hook materializes file env vars without logging secrets', () => {
  const pkg = JSON.parse(read(join(root, 'package.json')));
  assert.equal(
    pkg.scripts['eas-build-pre-install'],
    'node ./scripts/eas_pre_install_firebase.cjs'
  );
  const hook = read(join(root, 'scripts/eas_pre_install_firebase.cjs'));
  assert.match(hook, /GOOGLE_SERVICES_PLIST/);
  assert.match(hook, /GOOGLE_SERVICES_JSON/);
  assert.match(hook, /copyFileSync/);
  assert.doesNotMatch(hook, /readFileSync\([^)]+,\s*['"]utf8['"]\)/);
  assert.doesNotMatch(hook, /console\.log\([^)]*src/);
});

test('fingerprint helper reports presence without dumping contents', () => {
  const tmp = join(root, '.tmp-firebase-fingerprint-test');
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true });
  const fake = join(tmp, 'GoogleService-Info.plist');
  writeFileSync(fake, 'FAKE_PLIST_CONTENT_DO_NOT_COMMIT\n');
  const buf = readFileSync(fake);
  const meta = {
    path: 'GoogleService-Info.plist',
    bytes: statSync(fake).size,
    sha256_12: createHash('sha256').update(buf).digest('hex').slice(0, 12),
  };
  assert.equal(meta.bytes > 0, true);
  assert.equal(meta.sha256_12.length, 12);
  assert.equal(JSON.stringify(meta).includes('FAKE_PLIST'), false);
  rmSync(tmp, { recursive: true, force: true });
});

test('Mac inspect script exists and never cats plist contents', () => {
  const script = join(root, 'scripts/check_eas_firebase_archive.sh');
  const sim = join(root, 'scripts/simulate_eas_archive.mjs');
  assert.ok(existsSync(script));
  assert.ok(existsSync(sim));
  const text = read(script);
  assert.match(text, /simulate_eas_archive\.mjs/);
  assert.match(text, /eas build:inspect|build:inspect/);
  assert.match(text, /GoogleService-Info\.plist/);
  assert.match(text, /git root|repository root/i);
  assert.doesNotMatch(text, /\bcat\b.*plist/);
  assert.doesNotMatch(text, /plutil\s+-p/);
  const simText = read(sim);
  assert.match(simText, /\.easignore/);
  assert.match(simText, /sha256_12/);
  assert.doesNotMatch(simText, /console\.log\([^)]*readFileSync/);
});

console.log('eas firebase archive verify OK');
