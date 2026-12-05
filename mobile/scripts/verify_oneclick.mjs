import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const repo = join(root, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const readRepo = (rel) => readFileSync(join(repo, rel), 'utf8');

test('one-click script refuses production DB and starts LAN Django + Expo Go', () => {
  const sh = read('scripts/dev_iphone_api.sh');
  assert.match(sh, /DATABASE_URL/);
  assert.match(sh, /REFUSING/);
  assert.match(sh, /prepare_iphone_dev_db/);
  assert.match(sh, /PORT_IN_USE/);
  assert.match(sh, /--noreload/);
  assert.match(sh, /AUTH_DB_OK/);
  assert.match(sh, /LOGIN_FLOW_OK/);
  assert.match(sh, /expo start --go --lan/);
  assert.match(sh, /expo start --dev-client --lan/);
  assert.match(sh, /WASE_EXPO_MODE/);
  assert.match(sh, /LOGIN_API_PROBE/);
  assert.match(sh, /IPHONE_READY/);
  assert.doesNotMatch(sh, /onrender\.com/);
  // Tunnel alone is not claimed as API path.
  assert.doesNotMatch(sh, /expo start --go --tunnel/);
});

test('browse-mode allowlist includes native JWT auth paths', () => {
  const src = readRepo('app/browse_mode_services.py');
  assert.match(src, /\/api\/v1\/native/);
});

test('seed + prepare use demo credentials matching login UI', () => {
  const seed = readRepo('scripts/seed_dev_synthetic_data.py');
  const prep = readRepo('scripts/prepare_iphone_dev_db.py');
  const login = read('app/login.tsx');
  const mock = read('src/auth/localAuthMock.ts');
  assert.match(seed, /demo@waseda\.jp/);
  assert.match(seed, /demo-pass-123/);
  assert.match(seed, /terms_accepted/);
  assert.match(seed, /is_active = True/);
  assert.match(prep, /demo@waseda\.jp/);
  assert.match(mock, /demo@waseda\.jp/);
  assert.match(login, /liveApi/);
  assert.match(login, /実APIログイン/);
});

test('docs and npm scripts expose one or two commands', () => {
  assert.ok(existsSync(join(repo, 'docs/IPHONE_ONECLICK.md')));
  assert.ok(existsSync(join(repo, 'docs/IPHONE_DEV_BUILD.md')));
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.scripts['dev:iphone:api'], 'bash scripts/dev_iphone_api.sh');
  assert.match(pkg.scripts['dev:iphone:client'] || '', /WASE_EXPO_MODE=client/);
  const rootPkg = JSON.parse(readRepo('package.json'));
  assert.match(rootPkg.scripts['dev:iphone:api'], /dev_iphone_api\.sh/);
  assert.match(rootPkg.scripts['dev:iphone:client'] || '', /WASE_EXPO_MODE=client/);
});

console.log('oneclick verify OK');
