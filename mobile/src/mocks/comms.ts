/**
 * Japanese offline mocks for DM inbox / room / send and notifications.
 * Used when useNativeAuthMock || !allowLiveNetwork. Never hits production.
 */

import type {
  ChatMessage,
  DmInboxPayload,
  DmInboxTab,
  DmMessagesPage,
  DmRoomPayload,
  DmSendResult,
  DmStartResult,
  InboxItem,
} from '@/src/api/dmTypes';
import type {
  NotificationItem,
  NotificationsMarkReadPayload,
  NotificationsPayload,
  NotificationsUnreadPayload,
} from '@/src/api/notificationTypes';
import {
  MOCK_GROUP_INBOX,
  mockMessageRequestCount,
} from '@/src/mocks/groupDm';

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const now = Date.now();

const MOCK_INBOX: InboxItem[] = [
  {
    kind: 'dm',
    room_id: 101,
    display_name: '早稲田花子',
    subtitle: '政治経済学部 学部3年',
    status_label: '',
    thumbnail_url: '',
    unread_count: 2,
    is_blocked: false,
    updated_at: new Date(now - 5 * 60_000).toISOString(),
    latest_body: '明日のゼミ、資料持ってきてね！',
    latest_sender_name: '早稲田花子',
    latest_sender_is_operator_verified: false,
    partner: {
      id: 2,
      username: 'hanako_w',
      display_name: '早稲田花子',
      avatar_url: '',
      initial: '早',
      is_operator_verified: false,
    },
    product_id: null,
    spa_path: '/dm/101',
  },
  {
    kind: 'trade',
    room_id: 202,
    display_name: 'ミクロ経済学 教科書',
    subtitle: '取引チャット',
    status_label: '取引中',
    thumbnail_url: '',
    unread_count: 0,
    is_blocked: false,
    updated_at: new Date(now - 2 * 60 * 60_000).toISOString(),
    latest_body: '受け渡しは中央図書館入口でお願いします',
    latest_sender_name: 'あなた',
    partner: {
      id: 3,
      username: 'book_seller',
      display_name: '書籍太郎',
      avatar_url: '',
      initial: '書',
      is_operator_verified: false,
    },
    product_id: 55,
    spa_path: '/dm/202',
  },
  {
    kind: 'dm',
    room_id: 103,
    display_name: 'サークル代表',
    subtitle: '文化団体',
    status_label: '',
    thumbnail_url: '',
    unread_count: 0,
    is_blocked: false,
    updated_at: new Date(now - 26 * 60 * 60_000).toISOString(),
    latest_body: '新歓の日程が決まりました',
    latest_sender_name: 'サークル代表',
    partner: {
      id: 4,
      username: 'circle_lead',
      display_name: 'サークル代表',
      avatar_url: '',
      initial: 'サ',
      is_operator_verified: true,
    },
    product_id: null,
    spa_path: '/dm/103',
  },
];

type RoomStore = {
  room: DmRoomPayload['room'];
  messages: ChatMessage[];
};

const roomStores = new Map<number, RoomStore>();

function seedRoom(roomId: number): RoomStore {
  const existing = roomStores.get(roomId);
  if (existing) return existing;

  const inbox = MOCK_INBOX.find((c) => c.room_id === roomId);
  const partner = inbox?.partner ?? {
    id: 2,
    username: 'hanako_w',
    display_name: '早稲田花子',
    avatar_url: '',
    initial: '早',
    is_operator_verified: false,
  };

  const base: ChatMessage[] = [
    {
      id: roomId * 1000 + 1,
      sender_id: partner.id,
      sender_name: partner.display_name,
      sender_initial: partner.initial,
      avatar_url: '',
      body: 'こんにちは！モックDMです。',
      created_at: new Date(now - 40 * 60_000).toISOString(),
      is_mine: false,
      is_read: true,
      message_kind: 'text',
      share: null,
      sender_is_operator_verified: partner.is_operator_verified ?? false,
    },
    {
      id: roomId * 1000 + 2,
      sender_id: 1,
      sender_name: 'デモ太郎',
      sender_initial: 'デ',
      avatar_url: '',
      body: 'よろしく！本番APIには接続していません。',
      created_at: new Date(now - 35 * 60_000).toISOString(),
      is_mine: true,
      is_read: true,
      message_kind: 'text',
      share: null,
      sender_is_operator_verified: false,
    },
    {
      id: roomId * 1000 + 3,
      sender_id: partner.id,
      sender_name: partner.display_name,
      sender_initial: partner.initial,
      avatar_url: '',
      body: inbox?.latest_body || 'また連絡しますね。',
      created_at: inbox?.updated_at ?? new Date(now - 5 * 60_000).toISOString(),
      is_mine: false,
      is_read: (inbox?.unread_count ?? 0) === 0,
      message_kind: 'text',
      share: null,
      sender_is_operator_verified: partner.is_operator_verified ?? false,
    },
  ];

  // Extra older messages for pagination demo on room 101.
  if (roomId === 101) {
    for (let i = 0; i < 8; i++) {
      base.unshift({
        id: roomId * 1000 - 10 - i,
        sender_id: i % 2 === 0 ? partner.id : 1,
        sender_name: i % 2 === 0 ? partner.display_name : 'デモ太郎',
        sender_initial: i % 2 === 0 ? partner.initial : 'デ',
        avatar_url: '',
        body: `過去メッセージ ${8 - i}（ページング確認用）`,
        created_at: new Date(now - (60 + i * 15) * 60_000).toISOString(),
        is_mine: i % 2 !== 0,
        is_read: true,
        message_kind: 'text',
        share: null,
        sender_is_operator_verified: false,
      });
    }
  }

  const store: RoomStore = {
    room: {
      id: roomId,
      kind: 'dm',
      partner,
      is_blocked: false,
      can_send: true,
      request_status: 'active',
      message_request: null,
      latest_id: base[base.length - 1]?.id ?? 0,
    },
    messages: base,
  };
  roomStores.set(roomId, store);
  return store;
}

let nextTempRoomId = 9000;
let nextMessageId = 90_000;
const startedByUser = new Map<number, number>();

let mockNotifications: NotificationItem[] = [
  {
    id: 1,
    message: '早稲田花子さんがあなたをフォローしました',
    link: '/user/2/',
    spa_path: '/users/2',
    is_read: false,
    created_at: new Date(now - 12 * 60_000).toISOString(),
  },
  {
    id: 2,
    message: 'あなたの投稿にいいねがつきました',
    link: '/post/11/',
    spa_path: '/posts/11',
    is_read: false,
    created_at: new Date(now - 55 * 60_000).toISOString(),
  },
  {
    id: 3,
    message: '書籍太郎さんからメッセージが届きました',
    link: '/dm/202/',
    spa_path: '/dm/202',
    is_read: true,
    created_at: new Date(now - 3 * 60 * 60_000).toISOString(),
  },
  {
    id: 4,
    message: '履修レビューが投稿されました',
    link: '/courses/1/',
    spa_path: '/courses/1',
    is_read: true,
    created_at: new Date(now - 28 * 60 * 60_000).toISOString(),
  },
];

function allInboxRows(): InboxItem[] {
  return [...MOCK_GROUP_INBOX, ...MOCK_INBOX];
}

function filterInbox(tab: DmInboxTab): InboxItem[] {
  const rows = allInboxRows();
  if (tab === 'all') return rows.slice();
  if (tab === 'dm') {
    // Server tab "dm" includes group / group_invite (SPA parity).
    return rows.filter((c) =>
      ['dm', 'group', 'group_invite', 'recruiting', 'recruiting_invite'].includes(
        c.kind
      )
    );
  }
  if (tab === 'trade') return rows.filter((c) => c.kind === 'trade');
  if (tab === 'course') return rows.filter((c) => c.kind === 'course');
  return rows.slice();
}

export async function mockFetchDmInbox(
  tab: DmInboxTab = 'all'
): Promise<DmInboxPayload> {
  await delay(50);
  const rows = allInboxRows();
  const conversations = filterInbox(tab).map((c) => ({ ...c }));
  return {
    ok: true,
    tab,
    tab_counts: {
      all: rows.length,
      dm: rows.filter((c) =>
        ['dm', 'group', 'group_invite', 'recruiting', 'recruiting_invite'].includes(
          c.kind
        )
      ).length,
      trade: rows.filter((c) => c.kind === 'trade').length,
      course: 0,
    },
    message_request_count: mockMessageRequestCount(),
    conversations,
  };
}

export async function mockStartDm(userId: number): Promise<DmStartResult> {
  await delay(40);
  const existing = startedByUser.get(userId);
  if (existing) {
    return {
      ok: true,
      room_id: existing,
      created: false,
      spa_path: `/dm/${existing}`,
    };
  }
  const fromInbox = MOCK_INBOX.find((c) => c.partner?.id === userId);
  if (fromInbox) {
    startedByUser.set(userId, fromInbox.room_id);
    return {
      ok: true,
      room_id: fromInbox.room_id,
      created: false,
      spa_path: `/dm/${fromInbox.room_id}`,
    };
  }
  const roomId = nextTempRoomId++;
  startedByUser.set(userId, roomId);
  seedRoom(roomId);
  const store = roomStores.get(roomId)!;
  store.room.partner = {
    id: userId,
    username: `user_${userId}`,
    display_name: `ユーザー${userId}`,
    avatar_url: '',
    initial: 'ユ',
    is_operator_verified: false,
  };
  return {
    ok: true,
    room_id: roomId,
    created: true,
    spa_path: `/dm/${roomId}`,
  };
}

const PAGE_SIZE = 6;

export async function mockFetchDmRoom(roomId: number): Promise<DmRoomPayload> {
  await delay(45);
  const store = seedRoom(roomId);
  // Opening room marks theirs as read.
  store.messages = store.messages.map((m) =>
    m.is_mine ? m : { ...m, is_read: true }
  );
  const inbox = MOCK_INBOX.find((c) => c.room_id === roomId);
  if (inbox) inbox.unread_count = 0;

  const slice = store.messages.slice(-PAGE_SIZE);
  const hasMore = store.messages.length > PAGE_SIZE;
  return {
    ok: true,
    room: { ...store.room, latest_id: store.messages.at(-1)?.id ?? 0 },
    messages: slice.map((m) => ({ ...m })),
    has_more: hasMore,
    next_before: hasMore ? slice[0]?.id ?? null : null,
  };
}

export async function mockFetchDmMessages(
  roomId: number,
  opts?: { before?: number; after?: number }
): Promise<DmMessagesPage> {
  await delay(40);
  const store = seedRoom(roomId);
  if (opts?.after != null && opts.after > 0) {
    const newer = store.messages.filter((m) => m.id > opts.after!);
    return {
      ok: true,
      messages: newer.map((m) => ({ ...m })),
      latest_id: store.messages.at(-1)?.id ?? 0,
      can_send: store.room.can_send,
      is_blocked: store.room.is_blocked,
      has_more: false,
      next_before: null,
    };
  }
  if (opts?.before != null && opts.before > 0) {
    const older = store.messages.filter((m) => m.id < opts.before!);
    const slice = older.slice(-PAGE_SIZE);
    const hasMore = older.length > PAGE_SIZE;
    return {
      ok: true,
      messages: slice.map((m) => ({ ...m })),
      has_more: hasMore,
      next_before: hasMore ? slice[0]?.id ?? null : null,
    };
  }
  const slice = store.messages.slice(-PAGE_SIZE);
  const hasMore = store.messages.length > PAGE_SIZE;
  return {
    ok: true,
    messages: slice.map((m) => ({ ...m })),
    latest_id: store.messages.at(-1)?.id ?? 0,
    can_send: store.room.can_send,
    is_blocked: store.room.is_blocked,
    has_more: hasMore,
    next_before: hasMore ? slice[0]?.id ?? null : null,
  };
}

export async function mockSendDmMessage(
  roomId: number,
  body: string
): Promise<DmSendResult> {
  await delay(60);
  const store = seedRoom(roomId);
  const trimmed = body.trim();
  if (!trimmed) {
    throw new Error('empty_body');
  }
  const message: ChatMessage = {
    id: nextMessageId++,
    sender_id: 1,
    sender_name: 'デモ太郎',
    sender_initial: 'デ',
    avatar_url: '',
    body: trimmed,
    created_at: new Date().toISOString(),
    is_mine: true,
    is_read: false,
    message_kind: 'text',
    share: null,
    sender_is_operator_verified: false,
  };
  store.messages.push(message);
  store.room.latest_id = message.id;
  const inbox = MOCK_INBOX.find((c) => c.room_id === roomId);
  if (inbox) {
    inbox.latest_body = trimmed;
    inbox.latest_sender_name = 'あなた';
    inbox.updated_at = message.created_at;
  }
  return { ok: true, message };
}

export async function mockFetchNotifications(
  markRead: boolean
): Promise<NotificationsPayload> {
  await delay(40);
  let marked = 0;
  if (markRead) {
    marked = mockNotifications.filter((n) => !n.is_read).length;
    mockNotifications = mockNotifications.map((n) => ({ ...n, is_read: true }));
  }
  const unread = mockNotifications.filter((n) => !n.is_read).length;
  return {
    ok: true,
    notifications: mockNotifications.map((n) => ({ ...n })),
    unread_count: unread,
    marked_count: marked,
    pending_follow_request_count: 0,
  };
}

export async function mockFetchNotificationsUnread(): Promise<NotificationsUnreadPayload> {
  await delay(20);
  return {
    ok: true,
    unread_count: mockNotifications.filter((n) => !n.is_read).length,
  };
}

export async function mockMarkNotificationsRead(): Promise<NotificationsMarkReadPayload> {
  await delay(30);
  const marked = mockNotifications.filter((n) => !n.is_read).length;
  mockNotifications = mockNotifications.map((n) => ({ ...n, is_read: true }));
  return { ok: true, unread_count: 0, marked_count: marked };
}
