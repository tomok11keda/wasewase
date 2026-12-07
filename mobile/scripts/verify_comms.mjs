/**
 * Workstream B — Native DM + Notifications structural checks.
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

test('comms API modules exist with mock gate', () => {
  for (const file of [
    'src/api/dm.ts',
    'src/api/notifications.ts',
    'src/api/dmTypes.ts',
    'src/api/notificationTypes.ts',
    'src/mocks/comms.ts',
  ]) {
    assert.ok(existsSync(join(root, file)), file);
  }
  const dm = read('src/api/dm.ts');
  assert.match(dm, /useNativeAuthMock \|\| !apiConfig\.allowLiveNetwork/);
  assert.match(dm, /\/api\/v1\/dm\/inbox\//);
  assert.match(dm, /\/api\/v1\/dm\/start\//);
  assert.match(dm, /\/api\/v1\/dm\/rooms\//);
  assert.match(dm, /messages\/send/);
  assert.match(dm, /fetchDmInbox/);
  assert.match(dm, /startDm/);
  assert.match(dm, /fetchDmRoom/);
  assert.match(dm, /sendDmMessage/);

  const notif = read('src/api/notifications.ts');
  assert.match(notif, /useNativeAuthMock \|\| !apiConfig\.allowLiveNetwork/);
  assert.match(notif, /\/api\/v1\/notifications\//);
  assert.match(notif, /unread-count/);
  assert.match(notif, /mark-read/);
  assert.match(notif, /mark_read=0/);
  assert.match(notif, /resolveNotificationRoute/);
});

test('queryKeys cover dm and notifications', () => {
  const keys = read('src/api/queryKeys.ts');
  assert.match(keys, /dmInbox:\s*\(userId/);
  assert.match(keys, /dmRoom:\s*\(roomId/);
  assert.match(keys, /notifications:\s*\(userId/);
  assert.match(keys, /notifUnread:\s*\(userId/);
});

test('contracts re-export comms types', () => {
  const contracts = read('src/api/contracts.ts');
  assert.match(contracts, /InboxItem/);
  assert.match(contracts, /ChatMessage/);
  assert.match(contracts, /NotificationItem/);
  assert.match(contracts, /DmStartResult/);
});

test('comms screens and stack wiring', () => {
  assert.ok(existsSync(join(root, 'app/dm/index.tsx')));
  assert.ok(existsSync(join(root, 'app/dm/[roomId].tsx')));
  assert.ok(existsSync(join(root, 'app/notifications.tsx')));

  const inbox = read('app/dm/index.tsx');
  assert.match(inbox, /FlashList/);
  assert.match(inbox, /fetchDmInbox/);
  assert.match(inbox, /tab.*all|すべて/);
  assert.match(inbox, /RefreshControl/);
  assert.match(inbox, /pathname:\s*'\/dm\/\[roomId\]'|\/dm\/\$\{/);

  const room = read('app/dm/[roomId].tsx');
  assert.match(room, /FlatList|FlashList/);
  assert.match(room, /inverted/);
  assert.match(room, /KeyboardAvoidingView/);
  assert.match(room, /sendDmMessage/);
  assert.match(room, /_tempKey|temp-/);
  assert.match(room, /before/);
  assert.match(room, /再試行/);

  const notifications = read('app/notifications.tsx');
  assert.match(notifications, /fetchNotifications/);
  assert.match(notifications, /markNotificationsRead|すべて既読/);
  assert.match(notifications, /resolveNotificationRoute/);
  assert.match(notifications, /RefreshControl/);

  const layout = read('app/_layout.tsx');
  assert.match(layout, /dm\/index/);
  assert.match(layout, /dm\/\[roomId\]/);
  assert.match(layout, /notifications/);
});

test('home header and profile DM entry', () => {
  const home = read('app/(tabs)/index.tsx');
  assert.match(home, /\/notifications/);
  assert.match(home, /\/dm/);
  assert.match(home, /notifUnread|fetchNotificationsUnread/);

  const profile = read('app/users/[id].tsx');
  assert.match(profile, /startDm/);
  assert.match(profile, /メッセージ/);
  assert.match(profile, /can_send_dm/);
  assert.match(profile, /\/dm\/\$\{/);
});

test('AuthProvider clears QueryClient on logout', () => {
  const auth = read('src/auth/AuthProvider.tsx');
  assert.match(auth, /queryClient/);
  assert.match(auth, /queryClient\.clear\(\)/);
  const qc = read('src/api/queryClient.ts');
  assert.match(qc, /export const queryClient/);
});

test('Japanese mocks stay offline-safe', () => {
  const mock = read('src/mocks/comms.ts');
  assert.match(mock, /mockFetchDmInbox/);
  assert.match(mock, /mockStartDm/);
  assert.match(mock, /mockFetchDmRoom/);
  assert.match(mock, /mockSendDmMessage/);
  assert.match(mock, /mockFetchNotifications/);
  assert.match(mock, /こんにちは|メッセージ|通知/);
  assert.doesNotMatch(mock, /https?:\/\/(?!127\.0\.0\.1)/);
});

console.log('comms verify OK');
