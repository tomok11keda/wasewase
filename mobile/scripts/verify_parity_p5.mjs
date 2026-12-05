/**
 * Phase 5 WS-B — orgs / flea exhibit / settings / social leftovers structural checks.
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

test('organizations API uses exact Django paths with mock gate', () => {
  assert.ok(existsSync(join(root, 'src/api/organizations.ts')));
  assert.ok(existsSync(join(root, 'src/mocks/organizations.ts')));
  const api = read('src/api/organizations.ts');
  assert.match(api, /useNativeAuthMock \|\| !apiConfig\.allowLiveNetwork/);
  assert.match(api, /\/api\/v1\/me\/organizations\//);
  assert.match(api, /\/api\/v1\/organizations\/\$\{.*\}\//);
  assert.match(api, /\/api\/v1\/organizations\/\$\{.*\}\/posts\//);
  assert.match(api, /\/api\/v1\/organizations\/\$\{.*\}\/events\//);
  assert.match(api, /\/api\/v1\/organizations\/\$\{.*\}\/recruiting-chat\/join\//);
  assert.match(api, /\/api\/v1\/organizations\/\$\{.*\}\/recruiting-chat\/leave\//);
  assert.match(api, /\/api\/v1\/recruiting-chats\/\$\{.*\}\//);
  assert.match(api, /\/api\/v1\/recruiting-chats\/\$\{.*\}\/messages\//);
  assert.match(api, /messages\/send\//);
  assert.doesNotMatch(api, /\/api\/v1\/organizations\/.*\/follow\//);
  for (const name of [
    'fetchMeOrganizations',
    'fetchOrganizationDetail',
    'fetchOrganizationPosts',
    'fetchOrganizationEvents',
    'joinRecruitingChat',
    'leaveRecruitingChat',
    'fetchRecruitingRoom',
    'sendRecruitingMessage',
  ]) {
    assert.match(api, new RegExp(`export async function ${name}`));
  }
});

test('organization screens exist for list / detail / chat', () => {
  assert.ok(existsSync(join(root, 'app/organizations/index.tsx')));
  assert.ok(existsSync(join(root, 'app/organizations/[slug].tsx')));
  assert.ok(existsSync(join(root, 'app/organizations/chat/[roomId].tsx')));
  const detail = read('app/organizations/[slug].tsx');
  assert.match(detail, /joinRecruitingChat/);
  assert.match(detail, /leaveRecruitingChat/);
  assert.match(detail, /fetchOrganizationPosts/);
  assert.match(detail, /fetchOrganizationEvents/);
  assert.match(detail, /\/organizations\/chat\/\$\{/);
  const chat = read('app/organizations/chat/[roomId].tsx');
  assert.match(chat, /fetchRecruitingRoom/);
  assert.match(chat, /sendRecruitingMessage/);
  assert.match(chat, /inverted/);
});

test('discover search surfaces organizations', () => {
  const discover = read('app/(tabs)/discover.tsx');
  assert.match(discover, /organization/);
  assert.match(discover, /\/organizations\/\$\{/);
  assert.match(discover, /\/organizations/);
  // Exhibit / trades live on the フリマ tab (production parity), not Discover header.
  const fleaTab = read('app/(tabs)/flea.tsx');
  assert.match(fleaTab, /\/flea\/exhibit/);
  const mock = read('src/mocks/studentLife.ts');
  assert.match(mock, /kind: 'organization'/);
  assert.match(mock, /listMockOrganizationsForSearch/);
});

test('flea create / delete use multipart product endpoints', () => {
  const flea = read('src/api/flea.ts');
  assert.match(flea, /createListing/);
  assert.match(flea, /deleteListing/);
  assert.match(flea, /fetchExhibitMeta/);
  assert.match(flea, /\/api\/v1\/flea\/products\//);
  assert.match(flea, /\/api\/v1\/flea\/products\/\$\{pk\}\/delete\//);
  assert.match(flea, /formData: form/);
  assert.doesNotMatch(flea, /\/api\/v1\/flea\/products\/\$\{.*\}\/edit\//);
  assert.ok(existsSync(join(root, 'app/flea/exhibit.tsx')));
  const exhibit = read('app/flea/exhibit.tsx');
  assert.match(exhibit, /createListing/);
  assert.match(exhibit, /handover_campus/);
  assert.match(exhibit, /image/);
  const detail = read('app/flea/[id].tsx');
  assert.match(detail, /deleteListing/);
  assert.match(detail, /can_delete/);
  assert.match(detail, /出品を削除/);
});

test('settings hub wires account / logout / bookmarks', () => {
  assert.ok(existsSync(join(root, 'app/settings/index.tsx')));
  assert.ok(existsSync(join(root, 'app/settings/bookmarks.tsx')));
  const settings = read('app/settings/index.tsx');
  assert.match(settings, /logout/);
  assert.match(settings, /\/settings\/profile/);
  assert.match(settings, /\/settings\/bookmarks/);
  assert.match(settings, /アカウント/);
  assert.doesNotMatch(settings, /account\/delete|toggleMute|\/mute\//i);
  const bookmarks = read('app/settings/bookmarks.tsx');
  assert.match(bookmarks, /fetchProfileBookmarks/);
});

test('profile block + avatar multipart + bookmarks APIs', () => {
  const profile = read('src/api/profile.ts');
  assert.match(profile, /toggleBlock/);
  assert.match(profile, /\/api\/v1\/profile\/\$\{profileId\}\/block\//);
  assert.match(profile, /fetchProfileBookmarks/);
  assert.match(profile, /\/api\/v1\/profile\/\$\{profileId\}\/bookmarks\//);
  assert.match(profile, /formData: form/);
  assert.match(profile, /avatar/);
  const users = read('app/users/[id].tsx');
  assert.match(users, /toggleBlock/);
  assert.match(users, /ブロック/);
  const meSettings = read('app/settings/profile.tsx');
  assert.match(meSettings, /avatar/);
  assert.match(meSettings, /pickAvatarSafe|ImagePicker/);
});

test('timeline bookmark + quote share paths', () => {
  const actions = read('src/api/timelineActions.ts');
  assert.match(actions, /toggleBookmark/);
  assert.match(actions, /\/api\/v1\/timeline\/\$\{postId\}\/bookmark\//);
  assert.match(actions, /fetchQuotePreview/);
  assert.match(actions, /\/api\/v1\/timeline\/\$\{postId\}\/quote\//);
  const compose = read('src/api/compose.ts');
  assert.match(compose, /quoted_post_id/);
  const post = read('app/posts/[id].tsx');
  assert.match(post, /toggleBookmark/);
  assert.match(post, /\/compose\?quote=/);
  const composeUi = read('app/compose.tsx');
  assert.match(composeUi, /quoted_post_id|quotedPostId/);
  assert.match(composeUi, /fetchQuotePreview/);
  const card = read('components/FeedPostCard.tsx');
  assert.match(card, /onPressBookmark/);
  assert.match(card, /onPressQuote/);
});

test('queryKeys include org / bookmarks / exhibit meta', () => {
  const keys = read('src/api/queryKeys.ts');
  assert.match(keys, /meOrganizations:/);
  assert.match(keys, /organization:/);
  assert.match(keys, /organizationPosts:/);
  assert.match(keys, /organizationEvents:/);
  assert.match(keys, /organizationChat:/);
  assert.match(keys, /profileBookmarks:/);
  assert.match(keys, /fleaExhibitMeta:/);
});

test('stack layout registers phase5 routes', () => {
  const layout = read('app/_layout.tsx');
  assert.match(layout, /organizations\/index/);
  assert.match(layout, /organizations\/\[slug\]/);
  assert.match(layout, /organizations\/chat\/\[roomId\]/);
  assert.match(layout, /flea\/exhibit/);
  assert.match(layout, /settings\/index/);
  assert.match(layout, /settings\/bookmarks/);
});

test('coupons stay off-tab; flea is the fifth production tab', () => {
  assert.equal(existsSync(join(root, 'app/(tabs)/coupons.tsx')), false);
  assert.ok(existsSync(join(root, 'app/(tabs)/flea.tsx')));
  const fleaTab = read('app/(tabs)/flea.tsx');
  assert.match(fleaTab, /fetchFleaList/);
  assert.doesNotMatch(fleaTab, /redeemCoupon|stripe|checkout/i);
  const layout = read('app/(tabs)/_layout.tsx');
  assert.match(layout, /name="flea"/);
  assert.doesNotMatch(layout, /name="coupons"/);
});
