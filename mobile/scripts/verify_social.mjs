/**
 * Workstream B — compose / profile posts / follow / me profile / delete.
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

test('social API modules exist', () => {
  assert.ok(existsSync(join(root, 'src/api/compose.ts')));
  assert.ok(existsSync(join(root, 'src/api/profile.ts')));
  assert.ok(existsSync(join(root, 'src/api/timelineActions.ts')));
  assert.ok(existsSync(join(root, 'src/mocks/social.ts')));
  const compose = read('src/api/compose.ts');
  assert.match(compose, /createTimelinePost/);
  assert.match(compose, /FormData/);
  assert.match(compose, /useNativeAuthMock \|\| !apiConfig\.allowLiveNetwork/);
  const actions = read('src/api/timelineActions.ts');
  assert.match(actions, /deletePost/);
  assert.match(actions, /DELETE/);
  const profile = read('src/api/profile.ts');
  assert.match(profile, /fetchProfilePosts/);
  assert.match(profile, /toggleFollow/);
  assert.match(profile, /fetchMeProfile/);
  assert.match(profile, /patchMeProfile/);
});

test('contracts and query keys cover social', () => {
  const contracts = read('src/api/contracts.ts');
  assert.match(contracts, /FollowToggleResult/);
  assert.match(contracts, /MeProfilePayload/);
  assert.match(contracts, /MeProfilePatch/);
  assert.match(contracts, /ComposeImageAsset/);
  const keys = read('src/api/queryKeys.ts');
  assert.match(keys, /profilePosts/);
  assert.match(keys, /meProfile/);
});

test('compose and settings screens wired', () => {
  assert.ok(existsSync(join(root, 'app/compose.tsx')));
  assert.ok(existsSync(join(root, 'app/settings/profile.tsx')));
  const compose = read('app/compose.tsx');
  assert.match(compose, /createTimelinePost/);
  assert.match(compose, /home-timeline/);
  assert.match(compose, /expo-image-picker|画像を追加/);
  const settings = read('app/settings/profile.tsx');
  assert.match(settings, /patchMeProfile/);
  assert.match(settings, /fetchMeProfile/);
  const layout = read('app/_layout.tsx');
  assert.match(layout, /compose/);
  assert.match(layout, /settings\/profile/);
});

test('profile posts list and optimistic follow', () => {
  const profile = read('app/users/[id].tsx');
  assert.match(profile, /FlashList/);
  assert.match(profile, /fetchProfilePosts/);
  assert.match(profile, /toggleFollow/);
  assert.match(profile, /onMutate/);
  assert.match(profile, /router\.push\(`\/posts\/\$\{/);
});

test('home compose entry and post delete', () => {
  const home = read('app/(tabs)/index.tsx');
  assert.match(home, /\/compose/);
  assert.match(home, /fab|composeHeaderBtn/);
  const post = read('app/posts/[id].tsx');
  assert.match(post, /deletePost/);
  assert.match(post, /can_delete/);
  assert.match(post, /router\.back/);
  assert.match(post, /invalidateQueries/);
});

test('social mocks stay offline-safe', () => {
  const mock = read('src/mocks/social.ts');
  assert.match(mock, /mockCreateTimelinePost/);
  assert.match(mock, /mockDeletePost/);
  assert.match(mock, /mockFetchProfilePosts/);
  assert.match(mock, /mockToggleFollow/);
  assert.match(mock, /mockPatchMeProfile/);
  assert.doesNotMatch(mock, /https?:\/\/(?!127\.0\.0\.1)/);
});

console.log('social verify OK');
