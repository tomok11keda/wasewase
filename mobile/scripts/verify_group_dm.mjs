/**
 * Phase 4 WS-B — Group DM + Message Requests structural checks.
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

test('group/request API modules and exact endpoints', () => {
  for (const file of [
    'src/api/dm.ts',
    'src/api/dmTypes.ts',
    'src/mocks/comms.ts',
    'src/mocks/groupDm.ts',
  ]) {
    assert.ok(existsSync(join(root, file)), file);
  }

  const dm = read('src/api/dm.ts');
  assert.match(dm, /useNativeAuthMock \|\| !apiConfig\.allowLiveNetwork/);
  assert.match(dm, /\/api\/v1\/dm\/groups\//);
  assert.match(dm, /\/api\/v1\/dm\/groups\/\$\{.*\}\//);
  assert.match(dm, /messages\/send/);
  assert.match(dm, /\/invite\//);
  assert.match(dm, /invitations\/accept/);
  assert.match(dm, /invitations\/decline/);
  assert.match(dm, /\/api\/v1\/dm\/message-requests\//);
  assert.match(dm, /\/api\/v1\/dm\/rooms\/\$\{.*\}\/requests\/accept\//);
  assert.match(dm, /\/api\/v1\/dm\/rooms\/\$\{.*\}\/requests\/decline\//);
  assert.match(dm, /fetchGroupCandidates/);
  assert.match(dm, /createGroup/);
  assert.match(dm, /fetchGroupRoom/);
  assert.match(dm, /fetchGroupMessages/);
  assert.match(dm, /sendGroupMessage/);
  assert.match(dm, /inviteToGroup/);
  assert.match(dm, /acceptGroupInvitation/);
  assert.match(dm, /declineGroupInvitation/);
  assert.match(dm, /fetchMessageRequests/);
  assert.match(dm, /acceptMessageRequest/);
  assert.match(dm, /declineMessageRequest/);
  assert.doesNotMatch(dm, /\/api\/v1\/dm\/group-chats\//);
  assert.doesNotMatch(dm, /\/api\/v1\/dm\/requests\//);
});

test('dmTypes cover group + message request contracts', () => {
  const types = read('src/api/dmTypes.ts');
  assert.match(types, /GroupRoomDetail/);
  assert.match(types, /GroupRoomPayload/);
  assert.match(types, /MessageRequestItem/);
  assert.match(types, /MessageRequestsPayload/);
  assert.match(types, /membership_status/);
  assert.match(types, /pending_invite/);
  assert.match(types, /DmInboxSegment/);
  assert.match(types, /reply_to/);

  const contracts = read('src/api/contracts.ts');
  assert.match(contracts, /GroupRoomDetail/);
  assert.match(contracts, /MessageRequestItem/);
  assert.match(contracts, /GroupCreateResult/);
});

test('queryKeys cover group room/messages/requests', () => {
  const keys = read('src/api/queryKeys.ts');
  assert.match(keys, /dmGroupRoom:\s*\(roomId/);
  assert.match(keys, /dmGroupMessages:\s*\(roomId/);
  assert.match(keys, /dmGroupCandidates:\s*\(userId/);
  assert.match(keys, /dmMessageRequests:\s*\(userId/);
});

test('screens and stack wiring for group DM + requests', () => {
  assert.ok(existsSync(join(root, 'app/dm/index.tsx')));
  assert.ok(existsSync(join(root, 'app/dm/groups/new.tsx')));
  assert.ok(existsSync(join(root, 'app/dm/groups/[roomId].tsx')));
  assert.ok(existsSync(join(root, 'app/dm/requests.tsx')));

  const inbox = read('app/dm/index.tsx');
  assert.match(inbox, /すべて/);
  assert.match(inbox, /グループ/);
  assert.match(inbox, /リクエスト/);
  assert.match(inbox, /fetchDmInbox/);
  assert.match(inbox, /fetchMessageRequests|dm\/requests/);
  assert.match(inbox, /kind === 'group'|kind === \"group\"/);
  assert.match(inbox, /dm\/groups\//);
  assert.match(inbox, /ログインが必要/);

  const create = read('app/dm/groups/new.tsx');
  assert.match(create, /fetchGroupCandidates/);
  assert.match(create, /createGroup/);
  assert.match(create, /member_ids|selected/);
  assert.match(create, /グループ名/);
  assert.match(create, /ログインが必要/);

  const groupRoom = read('app/dm/groups/[roomId].tsx');
  assert.match(groupRoom, /fetchGroupRoom/);
  assert.match(groupRoom, /sendGroupMessage/);
  assert.match(groupRoom, /can_send|canSend/);
  assert.match(groupRoom, /acceptGroupInvitation/);
  assert.match(groupRoom, /declineGroupInvitation/);
  assert.match(groupRoom, /KeyboardAvoidingView/);
  assert.match(groupRoom, /ログインが必要/);

  const requests = read('app/dm/requests.tsx');
  assert.match(requests, /fetchMessageRequests/);
  assert.match(requests, /acceptMessageRequest/);
  assert.match(requests, /declineMessageRequest/);
  assert.match(requests, /承認/);
  assert.match(requests, /拒否/);
  assert.match(requests, /ログインが必要/);

  const layout = read('app/_layout.tsx');
  assert.match(layout, /dm\/groups\/new/);
  assert.match(layout, /dm\/groups\/\[roomId\]/);
  assert.match(layout, /dm\/requests/);
});

test('Japanese mocks stay offline-safe', () => {
  const groupMock = read('src/mocks/groupDm.ts');
  assert.match(groupMock, /mockFetchGroupCandidates/);
  assert.match(groupMock, /mockCreateGroup/);
  assert.match(groupMock, /mockFetchGroupRoom/);
  assert.match(groupMock, /mockSendGroupMessage/);
  assert.match(groupMock, /mockFetchMessageRequests/);
  assert.match(groupMock, /mockAcceptMessageRequest/);
  assert.match(groupMock, /ゼミ|グループ|リクエスト|招待/);
  assert.doesNotMatch(groupMock, /https?:\/\/(?!127\.0\.0\.1)/);

  const comms = read('src/mocks/comms.ts');
  assert.match(comms, /MOCK_GROUP_INBOX/);
  assert.match(comms, /mockMessageRequestCount/);
});

test('package.json includes verify_group_dm', () => {
  const pkg = read('package.json');
  assert.match(pkg, /verify_group_dm\.mjs/);
});

console.log('group dm verify OK');
