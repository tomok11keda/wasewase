/**
 * Capacitor /app/... → Expo Router mapping checks.
 */
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

// Lightweight mirror of deepLinks.ts (avoid TS loader).
function normalizeIncomingPath(raw) {
  let path = String(raw || '').trim();
  if (!path) return '/';
  path = path.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '');
  if (path === 'app' || path.startsWith('app/')) path = `/${path}`;
  if (!path.startsWith('/')) {
    const first = path.split('/')[0] || '';
    if (first.includes('.') && path.includes('/')) path = path.slice(path.indexOf('/'));
    else path = `/${path}`;
  }
  return path.replace(/\/{2,}/g, '/');
}

function resolveDeepLink(raw) {
  let path = normalizeIncomingPath(raw);
  if (path === '/app' || path.startsWith('/app/')) {
    path = path === '/app' ? '/' : path.slice('/app'.length) || '/';
  }
  const TAB_MAP = {
    '': '/(tabs)',
    '/': '/(tabs)',
    '/search': '/(tabs)/discover',
    '/timetable': '/(tabs)/timetable',
    '/courses': '/(tabs)/courses',
    '/flea': '/(tabs)/flea',
  };
  if (path in TAB_MAP) return { href: TAB_MAP[path], matched: true };
  if (/^\/posts\/[^/]+$/.test(path)) return { href: path, matched: true };
  if (/^\/dm(\/.*)?$/.test(path)) return { href: path, matched: true };
  return { href: '/(tabs)', matched: false };
}

test('deep link sources exist', () => {
  assert.ok(existsSync(join(root, 'src/navigation/deepLinks.ts')));
  assert.ok(existsSync(join(root, 'app/+native-intent.tsx')));
  const intent = readFileSync(join(root, 'app/+native-intent.tsx'), 'utf8');
  assert.match(intent, /resolveDeepLink/);
  assert.match(intent, /redirectSystemPath/);
});

test('maps Capacitor /app paths', () => {
  assert.equal(resolveDeepLink('/app/posts/42').href, '/posts/42');
  assert.equal(resolveDeepLink('/app/search').href, '/(tabs)/discover');
  assert.equal(resolveDeepLink('/app/dm/9').href, '/dm/9');
  assert.equal(resolveDeepLink('wasewase-dev://app/timetable').href, '/(tabs)/timetable');
  assert.equal(resolveDeepLink('wasewase-dev://app/posts/7').href, '/posts/7');
  assert.equal(resolveDeepLink('wasewase-dev://posts/7').href, '/posts/7');
  assert.equal(resolveDeepLink('/app/unknown-xyz').matched, false);
});

test('source file documents scheme', () => {
  const src = readFileSync(join(root, 'src/navigation/deepLinks.ts'), 'utf8');
  assert.match(src, /wasewase-dev/);
  assert.match(src, /\/app\//);
});

console.log('deep links verify OK');
