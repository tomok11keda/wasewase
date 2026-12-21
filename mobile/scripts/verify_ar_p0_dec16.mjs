/**
 * Structural gate for docs/AR_P0_DEC16.md (App Review P0 pack).
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const repo = join(root, '..');
const packPath = join(repo, 'docs/AR_P0_DEC16.md');
const gapPath = join(repo, 'docs/RN_RELEASE_GAP.md');

test('AR-P0 Dec16 pack exists', () => {
  assert.ok(existsSync(packPath), 'docs/AR_P0_DEC16.md must exist');
});

test('AR-P0 Dec16 pack covers 1–6 and human gates', () => {
  const src = readFileSync(packPath, 'utf8');
  for (const id of [
    'AR-P0-1',
    'AR-P0-2',
    'AR-P0-3',
    'AR-P0-4',
    'AR-P0-5',
    'AR-P0-6',
  ]) {
    assert.match(src, new RegExp(id));
  }
  assert.match(src, /A→B→A|A→B→A/);
  assert.match(src, /FCM|push-token/);
  assert.match(src, /SecureStore|queryClient\.clear|stale_response/);
  assert.match(src, /com\.wasewase\.app\.rn/);
  assert.match(src, /com\.wasewase\.app/);
  assert.match(src, /Capacitor/);
  assert.match(src, /App Store Connect|ASC/);
  assert.match(src, /NO-GO/);
  assert.match(src, /GoogleService-Info\.plist/);
  assert.match(src, /7ad6006|1b2107e/);
  assert.match(src, /AR_REVIEW_DEC21|2026-12-21/);
});

test('release gap still references Dec16 AR-P0 table', () => {
  const gap = readFileSync(gapPath, 'utf8');
  assert.match(gap, /AR-P0-1/);
  assert.match(gap, /2026-12-16|2026-12-21/);
  assert.match(gap, /AR_P0_DEC16|RN_DEVICE_VERIFY_ONCE|AR_REVIEW_DEC21/);
});

test('Dec21 readiness pack exists', () => {
  const dec21 = join(repo, 'docs/AR_REVIEW_DEC21.md');
  assert.ok(existsSync(dec21), 'docs/AR_REVIEW_DEC21.md must exist');
  const src = readFileSync(dec21, 'utf8');
  assert.match(src, /NO-GO/);
  assert.match(src, /ROUTE_LIVE_AUTH_REACHED|invalid_credentials/);
  assert.match(src, /ホーム → 見つける → 時間割 → 授業 → フリマ/);
});
