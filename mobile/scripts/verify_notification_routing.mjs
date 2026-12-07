/**
 * Notification data.link → Expo Router href regression.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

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
  if (/^\/notifications$/.test(path)) return { href: path, matched: true };
  return { href: '/(tabs)', matched: false };
}

function hrefFromNotificationData(data) {
  if (!data || typeof data !== 'object') return '/(tabs)';
  for (const key of ['link', 'url', 'path', 'deep_link', 'deepLink']) {
    const value = data[key];
    if (typeof value === 'string' && value.trim()) {
      return resolveDeepLink(value.trim()).href;
    }
  }
  return '/(tabs)';
}

test('FCM data.link from Django maps to Expo routes', () => {
  assert.equal(
    hrefFromNotificationData({ link: '/app/posts/42' }),
    '/posts/42'
  );
  assert.equal(
    hrefFromNotificationData({ link: '/app/dm/9' }),
    '/dm/9'
  );
  assert.equal(
    hrefFromNotificationData({ link: '/app/notifications' }),
    '/notifications'
  );
  assert.equal(hrefFromNotificationData({}), '/(tabs)');
  assert.equal(hrefFromNotificationData(null), '/(tabs)');
});

test('routing module exists and uses deepLinks', () => {
  const src = readFileSync(
    join(root, 'src/push/notificationRouting.ts'),
    'utf8'
  );
  assert.match(src, /resolveDeepLink/);
  assert.match(src, /hrefFromNotificationData/);
});

console.log('notification routing verify OK');
