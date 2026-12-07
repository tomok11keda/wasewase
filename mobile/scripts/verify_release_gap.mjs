/**
 * Structural checks for docs/RN_RELEASE_GAP.md (post formal land).
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const repo = join(root, '..');
const gapPath = join(repo, 'docs/RN_RELEASE_GAP.md');

test('release gap doc exists', () => {
  assert.ok(existsSync(gapPath), 'docs/RN_RELEASE_GAP.md must exist');
});

test('release gap doc covers post-land P0 / P1 / P2 and tip SHAs', () => {
  const src = readFileSync(gapPath, 'utf8');
  assert.match(src, /\bP0\b/);
  assert.match(src, /\bP1\b/);
  assert.match(src, /\bP2\b/);
  assert.match(src, /dbd2e3e/);
  assert.match(src, /9682645/);
  assert.match(src, /db15159/);
  assert.match(src, /NO-GO/);
  assert.match(src, /com\.wasewase\.app\.rn/);
  assert.match(src, /Capacitor/);
  assert.match(src, /Dev Build|Development Build/);
  assert.match(src, /CLOSED/);
  assert.match(src, /RN_MINIMAL_VERIFY/);
});

test('minimal verify doc is linked from gap review', () => {
  assert.ok(existsSync(join(repo, 'docs/RN_MINIMAL_VERIFY.md')));
  const inv = readFileSync(join(repo, 'docs/PR_INVENTORY.md'), 'utf8');
  assert.match(inv, /RN_RELEASE_GAP/);
  assert.match(inv, /Phase 6/);
  assert.match(inv, /#38/);
  assert.match(inv, /#40/);
});
