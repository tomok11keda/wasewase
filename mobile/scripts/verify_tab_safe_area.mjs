/**
 * Prevent double top Safe Area on tab screens (nav header + SafeAreaView edges top).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

const TAB_SCREENS = [
  'app/(tabs)/index.tsx',
  'app/(tabs)/discover.tsx',
  'app/(tabs)/timetable.tsx',
  'app/(tabs)/courses.tsx',
  'app/(tabs)/flea.tsx',
];

test('tab layout shows native header on device', () => {
  const layout = read('app/(tabs)/_layout.tsx');
  assert.match(layout, /headerShown:\s*useClientOnlyValue\(false,\s*true\)/);
});

test('tab screens do not pad top SafeArea under the nav header', () => {
  for (const file of TAB_SCREENS) {
    const src = read(file);
    assert.match(src, /SafeAreaView/, `${file} should still use SafeAreaView`);
    assert.doesNotMatch(
      src,
      /edges=\{\['top'\]\}/,
      `${file} must not use edges={['top']} (double inset under Tabs header)`
    );
    assert.match(
      src,
      /edges=\{\[\]\}/,
      `${file} should use edges={[]} so notch is handled by the header only`
    );
  }
});

console.log('tab safe area verify OK');
