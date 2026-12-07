/**
 * Structural checks for iPhone once + tunnel/API separation.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const repo = join(root, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const readRepo = (rel) => readFileSync(join(repo, rel), 'utf8');

test('verify:iphone:once wires smoke + tunnel flags', () => {
  const once = read('scripts/verify_iphone_once.sh');
  assert.match(once, /WASE_RUN_REAL_API_SMOKE/);
  assert.match(once, /WASE_EXPO_TUNNEL/);
  assert.match(once, /WASE_API_PUBLIC_BASE/);
  assert.match(once, /dev_iphone_api\.sh/);
  assert.match(once, /カレンダー/);
});

test('dev_iphone_api refuses production API override and runs smoke', () => {
  const sh = read('scripts/dev_iphone_api.sh');
  assert.match(sh, /smoke_real_api\.mjs/);
  assert.match(sh, /WASE_API_PUBLIC_BASE/);
  assert.match(sh, /EXPO_PUBLIC_ALLOW_DEV_TUNNEL_API/);
  assert.match(sh, /WASE_EXPO_TRANSPORT/);
  assert.match(sh, /REFUSING production/);
});

test('device once doc covers tunnel vs API', () => {
  const doc = readRepo('docs/RN_DEVICE_VERIFY_ONCE.md');
  assert.match(doc, /Tunnel ≠ API|Expo Tunnel と Django/);
  assert.match(doc, /trycloudflare/);
  // Tip SHA/PR number advances; keep structural anchors only.
  assert.match(doc, /基準 tip:.*`main`/);
  assert.match(doc, /smoke_real_api/);
  assert.match(doc, /見つける|時間割|授業トーク|フリマ/);
});

console.log('iphone once flow verify OK');
