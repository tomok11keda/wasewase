import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

test('interaction contracts and query keys exist', () => {
  assert.ok(existsSync(join(root, 'src/api/contracts.ts')));
  assert.ok(existsSync(join(root, 'src/api/queryKeys.ts')));
  assert.ok(existsSync(join(root, 'src/api/timelineActions.ts')));
  assert.ok(existsSync(join(root, 'src/api/profile.ts')));
  assert.ok(existsSync(join(root, 'src/api/cacheUpdates.ts')));
  const contracts = read('src/api/contracts.ts');
  assert.match(contracts, /TimelineComment/);
  assert.match(contracts, /ProfilePayload/);
  assert.match(contracts, /LikeToggleResult/);
  assert.match(contracts, /can_view_timetable/);
  assert.match(contracts, /is_timetable_public/);
});

test('post detail and profile screens wired', () => {
  assert.ok(existsSync(join(root, 'app/posts/[id].tsx')));
  assert.ok(existsSync(join(root, 'app/users/[id].tsx')));
  const post = read('app/posts/[id].tsx');
  assert.match(post, /toggleLike/);
  assert.match(post, /addComment/);
  assert.match(post, /onMutate/);
  const profile = read('app/users/[id].tsx');
  assert.match(profile, /fetchProfile/);
  assert.match(profile, /can_view_timetable|時間割/);
  const layout = read('app/_layout.tsx');
  assert.match(layout, /posts\/\[id\]/);
  assert.match(layout, /users\/\[id\]/);
  assert.match(layout, /timetable\/user\/\[userPk\]/);
});

test('home feed navigates and likes optimistically', () => {
  const home = read('app/(tabs)/index.tsx');
  assert.match(home, /router\.push\(`\/posts\/\$\{/);
  assert.match(home, /router\.push\(`\/users\/\$\{/);
  assert.match(home, /patchPostInHomeCache/);
  assert.match(home, /toggleLike/);
  assert.match(home, /queryKeys\.homeTimeline/);
});

test('mock interactions stay offline-safe', () => {
  const mock = read('src/mocks/interactions.ts');
  assert.match(mock, /mockToggleLike/);
  assert.match(mock, /mockAddComment/);
  assert.match(mock, /mockFetchProfile/);
  const actions = read('src/api/timelineActions.ts');
  assert.match(actions, /useNativeAuthMock \|\| !apiConfig\.allowLiveNetwork/);
});

console.log('interactions verify OK');
