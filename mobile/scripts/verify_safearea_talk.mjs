/**
 * Regression: stack header clearance (iOS 26) + course talk open paths.
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

test('StackScreen uses header height clearance without fixed pixel top pads', () => {
  const src = read('src/ui/StackScreen.tsx');
  assert.match(src, /useStackHeaderClearance|HeaderHeightContext/);
  assert.match(src, /isIOS26OrHigher|Platform\.Version/);
  assert.match(src, /unstable_safeAreaEdges/);
  assert.doesNotMatch(src, /paddingTop:\s*\d{2,}/);
});

test('notifications and DM inbox use StackScreen (not raw top SafeArea)', () => {
  const notif = read('app/notifications.tsx');
  const dm = read('app/dm/index.tsx');
  const room = read('app/dm/[roomId].tsx');
  assert.match(notif, /StackScreen/);
  assert.match(dm, /StackScreen/);
  assert.match(room, /StackScreen/);
  assert.doesNotMatch(notif, /SafeAreaView/);
  assert.doesNotMatch(dm, /from 'react-native-safe-area-context'/);
});

test('tab screens keep edges={[]} to avoid PR64 gray gap regression', () => {
  for (const f of [
    'app/(tabs)/index.tsx',
    'app/(tabs)/discover.tsx',
    'app/(tabs)/timetable.tsx',
    'app/(tabs)/courses.tsx',
    'app/(tabs)/flea.tsx',
  ]) {
    const src = read(f);
    assert.match(src, /edges=\{\[\]\}/);
    assert.doesNotMatch(src, /StackScreen/);
  }
});

test('course talk entry validates payload and uses typed replace', () => {
  const talk = read('app/courses/[id]/talk.tsx');
  assert.match(talk, /openCourseTalk/);
  assert.match(talk, /routeParamId/);
  assert.match(talk, /pathname:\s*'\/courses\/talk\/\[roomId\]'/);
  assert.match(talk, /invalid_payload|ルーム情報が不正/);
  assert.match(talk, /再試行/);
});

test('course detail opens talk via offering-scoped route (Cap parity)', () => {
  const detail = read('app/courses/[id]/index.tsx');
  assert.match(detail, /pathname:\s*'\/courses\/\[id\]\/talk'/);
  assert.doesNotMatch(detail, /openCourseTalk/);
  assert.match(detail, /openTalk/);
});

test('inbox conversationHref routes course rows to offering talk', () => {
  const dm = read('app/dm/index.tsx');
  assert.match(dm, /export function conversationHref/);
  assert.match(dm, /pathname:\s*'\/courses\/\[id\]\/talk'/);
  assert.match(dm, /offering_id/);
});

test('notification spa_path resolves course talk', () => {
  const src = read('src/api/notifications.ts');
  assert.match(src, /courses.*talk/);
  assert.match(src, /pathname:\s*'\/courses\/\[id\]\/talk'/);
});

test('expo route tree includes courses/[id]/talk and talk/[roomId]', () => {
  assert.ok(existsSync(join(root, 'app/courses/[id]/talk.tsx')));
  assert.ok(existsSync(join(root, 'app/courses/talk/[roomId].tsx')));
  assert.ok(existsSync(join(root, 'app/courses/[id]/index.tsx')));
  const layout = read('app/_layout.tsx');
  assert.match(layout, /courses\/\[id\]\/index/);
  assert.match(layout, /courses\/\[id\]\/talk/);
  assert.match(layout, /courses\/talk\/\[roomId\]/);
});

test('routeParam helper normalizes string|string[]', () => {
  const src = read('src/ui/routeParams.ts');
  assert.match(src, /Array\.isArray/);
  assert.match(src, /routeParamId/);
});

console.log('safearea + talk verify OK');
