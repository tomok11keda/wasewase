/**
 * Web is auxiliary — assert brand shell + tab icon fallback exist.
 */
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

test('web shell uses brand canvas (not forced OS dark body)', () => {
  assert.ok(existsSync(join(root, 'app/+html.tsx')));
  const html = read('app/+html.tsx');
  assert.match(html, /brand\.canvas/);
  assert.match(html, /color-scheme" content="light"/);
  assert.doesNotMatch(html, /prefers-color-scheme:\s*dark/);
  assert.match(html, /max-width:\s*430px/);
});

test('tab bar uses web glyph fallback', () => {
  assert.ok(existsSync(join(root, 'components/TabBarIcon.tsx')));
  const icon = read('components/TabBarIcon.tsx');
  assert.match(icon, /Platform\.OS === 'web'/);
  assert.match(icon, /webGlyph/);
  const tabs = read('app/(tabs)/_layout.tsx');
  assert.match(tabs, /TabBarIcon/);
  assert.doesNotMatch(tabs, /SymbolView/);
});

test('web token storage uses sessionStorage seam', () => {
  const src = read('src/api/secureStorage.ts');
  assert.match(src, /sessionStorage/);
  assert.match(src, /WEB_PREFIX/);
});

test('minimal verify doc exists in repo', () => {
  const doc = readFileSync(
    join(root, '..', 'docs/RN_MINIMAL_VERIFY.md'),
    'utf8'
  );
  assert.match(doc, /dev:iphone:client/);
  assert.match(doc, /Simulator\.app/);
  assert.match(doc, /避ける/);
});

console.log('web surface verify OK');
