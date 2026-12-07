/**
 * Regression: Expo Router typed Hrefs (no bare string → router.push).
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

test('typed-routes generator is wired into typecheck', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.scripts['typed-routes'], 'node scripts/generate_typed_routes.mjs');
  assert.match(pkg.scripts.typecheck, /typed-routes/);
  assert.ok(existsSync(join(root, 'scripts/generate_typed_routes.mjs')));
});

test('notification routes use object Hrefs for dynamic segments', () => {
  const src = read('src/api/notifications.ts');
  assert.match(src, /import type \{ Href \} from 'expo-router'/);
  assert.match(src, /pathname:\s*'\/posts\/\[id\]'/);
  assert.match(src, /pathname:\s*'\/users\/\[id\]'/);
  assert.match(src, /pathname:\s*'\/dm\/\[roomId\]'/);
  assert.doesNotMatch(
    src,
    /return `\/posts\/\$\{|return `\/users\/\$\{|return `\/dm\/\$\{/
  );
});

test('profile timetable open uses typed pathname object', () => {
  const src = read('app/users/[id].tsx');
  assert.match(src, /pathname:\s*'\/timetable\/user\/\[userPk\]'/);
  assert.match(src, /params:\s*\{\s*userPk:\s*profileId/);
  assert.doesNotMatch(src, /router\.push\(`\/timetable\/user\/\$\{/);
});

test('ExternalLink href prop is Expo Router Href', () => {
  const src = read('components/ExternalLink.tsx');
  assert.match(src, /type Href/);
  assert.match(src, /href:\s*Href/);
  assert.doesNotMatch(src, /href:\s*string/);
  assert.doesNotMatch(src, /@ts-ignore|as any/);
});
