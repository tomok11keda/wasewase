import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const repo = join(root, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const readRepo = (rel) => readFileSync(join(repo, rel), 'utf8');

test('GitHub Actions RN CI workflow covers mobile + django native', () => {
  const yml = readRepo('.github/workflows/rn-ci.yml');
  assert.match(yml, /npm test/);
  assert.match(yml, /npm run typecheck/);
  assert.match(yml, /verify_migration_dag/);
  assert.match(yml, /test_native_jwt_auth/);
  assert.match(yml, /test_native_bearer_security_matrix/);
  assert.match(yml, /DATABASE_PATH/);
  assert.match(yml, /workflow_dispatch/);
  assert.doesNotMatch(yml, /onrender\.com/);
  assert.doesNotMatch(yml, /DATABASE_URL/);
});

test('device validation package and seed script exist', () => {
  assert.ok(existsSync(join(repo, 'docs/IPHONE_DEVICE_VALIDATION.md')));
  assert.ok(existsSync(join(repo, 'scripts/seed_dev_synthetic_data.py')));
  const seed = readRepo('scripts/seed_dev_synthetic_data.py');
  assert.match(seed, /SEED_OK/);
  assert.match(seed, /REFUSING/);
});

test('perf probe refuses production and avoids FPS claims', () => {
  const src = read('scripts/perf_probe_real_api.mjs');
  assert.match(src, /PERF_PROBE_OK/);
  assert.match(src, /wasewase\.onrender\.com/);
  assert.match(src, /UI FPS unmeasured/);
  assert.doesNotMatch(src, /60\s*fps/i);
});

test('django helper prefers phase5 then phase4 tips', () => {
  const sh = read('scripts/run_local_django_for_iphone.sh');
  assert.match(sh, /rn-phase5/);
  assert.match(sh, /rn-phase4/);
  assert.match(sh, /WASE_NATIVE_JWT_AUTH_ENABLED=1/);
});

console.log('ci/perf verify OK');
