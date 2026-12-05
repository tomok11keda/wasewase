/**
 * Japanese offline mocks for group DM + message requests.
 * Used when useNativeAuthMock || !allowLiveNetwork. Never hits production.
 */

import type {
  ChatMessage,
  DmAuthor,
  DmMessagesPage,
  DmRoomPayload,
  DmSendResult,
  GroupCandidatesPayload,
  GroupCreateResult,
  GroupDeclineResult,
  GroupInviteResult,
  GroupRoomPayload,
  InboxItem,
  MessageRequestDeclineResult,
  MessageRequestItem,
  MessageRequestsPayload,
} from '@/src/api/dmTypes';

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const now = Date.now();

const MOCK_CANDIDATES: DmAuthor[] = [
  {
    id: 2,
    username: 'hanako_w',
    display_name: '早稲田花子',
    avatar_url: '',
    initial: '早',
    is_operator_verified: false,
  },
  {
    id: 3,
    username: 'book_seller',
    display_name: '書籍太郎',
    avatar_url: '',
    initial: '書',
    is_operator_verified: false,
  },
  {
    id: 4,
    username: 'circle_lead',
    display_name: 'サークル代表',
    avatar_url: '',
    initial: 'サ',
    is_operator_verified: true,
  },
  {
    id: 5,
    username: 'seminar_a',
    display_name: 'ゼミ仲間A',
    avatar_url: '',
    initial: 'ゼ',
    is_operator_verified: false,
  },
];

/** Inbox rows for kind=group / group_invite (merged into inbox mocks). */
export const MOCK_GROUP_INBOX: InboxItem[] = [
  {
    kind: 'group',
    room_id: 501,
    display_name: 'ゼミ連絡グループ',
    subtitle: 'メンバー 3人',
    status_label: '',
    thumbnail_url: '',
    unread_count: 1,
    is_blocked: false,
    updated_at: new Date(now - 18 * 60_000).toISOString(),
    latest_body: '来週の発表資料、共有フォルダに上げました',
    latest_sender_name: '早稲田花子',
    partner: null,
    product_id: null,
    spa_path: '/dm/groups/501',
  },
  {
    kind: 'group_invite',
    room_id: 502,
    display_name: '新歓準備チャット',
    subtitle: '招待されています',
    status_label: '招待',
    thumbnail_url: '',
    unread_count: 0,
    is_blocked: false,
    updated_at: new Date(now - 3 * 60 * 60_000).toISOString(),
    latest_body: 'サークル代表さんがあなたを招待しました',
    latest_sender_name: 'サークル代表',
    partner: null,
    product_id: null,
    spa_path: '/dm/groups/502',
  },
];

type GroupStore = {
  room: GroupRoomPayload['room'];
  messages: ChatMessage[];
};

const groupStores = new Map<number, GroupStore>();
let nextGroupRoomId = 6000;
let nextGroupMessageId = 70_000;
let nextInvitationId = 800;
let nextRequestId = 40;

let mockRequests: MessageRequestItem[] = [
  {
    id: 1,
    room_id: 301,
    status: 'pending',
    from_user: {
      id: 9,
      username: 'stranger_w',
      display_name: '未知の学生',
      avatar_url: '',
      initial: '未',
      is_operator_verified: false,
      department: '商学部',
      grade: '学部1年',
    },
    preview: 'はじめまして、授業について質問があります',
    updated_at: new Date(now - 45 * 60_000).toISOString(),
    spa_path: '/dm/301',
  },
];

function seedGroup(roomId: number): GroupStore {
  const existing = groupStores.get(roomId);
  if (existing) return existing;

  if (roomId === 502) {
    const store: GroupStore = {
      room: {
        id: 502,
        kind: 'group',
        name: '新歓準備チャット',
        members: [MOCK_CANDIDATES[2]!],
        member_count: 1,
        can_send: false,
        membership_status: 'pending_invite',
        invitation: {
          id: 11,
          status: 'pending',
          inviter: MOCK_CANDIDATES[2]!,
          created_at: new Date(now - 3 * 60 * 60_000).toISOString(),
        },
        pending_invites: [],
        latest_id: 0,
      },
      messages: [],
    };
    groupStores.set(roomId, store);
    return store;
  }

  const inbox = MOCK_GROUP_INBOX.find((c) => c.room_id === roomId);
  const members: DmAuthor[] = [
    {
      id: 1,
      username: 'demo_taro',
      display_name: 'デモ太郎',
      avatar_url: '',
      initial: 'デ',
      is_operator_verified: false,
    },
    MOCK_CANDIDATES[0]!,
    MOCK_CANDIDATES[4] ?? MOCK_CANDIDATES[1]!,
  ];
  const base: ChatMessage[] = [
    {
      id: roomId * 1000 + 1,
      sender_id: members[1]?.id ?? 2,
      sender_name: members[1]?.display_name ?? '早稲田花子',
      sender_initial: members[1]?.initial ?? '早',
      avatar_url: '',
      body: 'グループDMのモックです。',
      created_at: new Date(now - 50 * 60_000).toISOString(),
      is_mine: false,
      is_read: true,
      message_kind: 'text',
      share: null,
    },
    {
      id: roomId * 1000 + 2,
      sender_id: 1,
      sender_name: 'デモ太郎',
      sender_initial: 'デ',
      avatar_url: '',
      body: '了解！本番APIには接続していません。',
      created_at: new Date(now - 40 * 60_000).toISOString(),
      is_mine: true,
      is_read: true,
      message_kind: 'text',
      share: null,
    },
    {
      id: roomId * 1000 + 3,
      sender_id: members[1]?.id ?? 2,
      sender_name: members[1]?.display_name ?? '早稲田花子',
      sender_initial: members[1]?.initial ?? '早',
      avatar_url: '',
      body: inbox?.latest_body || 'また連絡します。',
      created_at: inbox?.updated_at ?? new Date(now - 18 * 60_000).toISOString(),
      is_mine: false,
      is_read: (inbox?.unread_count ?? 0) === 0,
      message_kind: 'text',
      share: null,
    },
  ];

  const store: GroupStore = {
    room: {
      id: roomId,
      kind: 'group',
      name: inbox?.display_name || `グループ #${roomId}`,
      members,
      member_count: members.length,
      can_send: true,
      membership_status: 'member',
      invitation: null,
      pending_invites: [],
      latest_id: base[base.length - 1]?.id ?? 0,
    },
    messages: base,
  };
  groupStores.set(roomId, store);
  return store;
}

const PAGE_SIZE = 6;

export async function mockFetchGroupCandidates(
  q: string = ''
): Promise<GroupCandidatesPayload> {
  await delay(40);
  const query = q.trim().toLowerCase();
  const filtered = query
    ? MOCK_CANDIDATES.filter(
        (c) =>
          c.display_name.toLowerCase().includes(query) ||
          c.username.toLowerCase().includes(query)
      )
    : MOCK_CANDIDATES.slice();
  return {
    ok: true,
    following: filtered.map((c) => ({ ...c })),
    candidates: filtered.map((c) => ({ ...c })),
  };
}

export async function mockCreateGroup(
  memberIds: number[],
  name?: string
): Promise<GroupCreateResult> {
  await delay(50);
  if (!memberIds.length) {
    throw new Error('empty_members');
  }
  const roomId = nextGroupRoomId++;
  const picked = MOCK_CANDIDATES.filter(
    (c) => c.id != null && memberIds.includes(c.id)
  );
  const me: DmAuthor = {
    id: 1,
    username: 'demo_taro',
    display_name: 'デモ太郎',
    avatar_url: '',
    initial: 'デ',
    is_operator_verified: false,
  };
  const members = [me, ...picked];
  const displayName =
    (name || '').trim() ||
    `${picked[0]?.display_name || 'グループ'}たち`;
  const welcome: ChatMessage = {
    id: nextGroupMessageId++,
    sender_id: 1,
    sender_name: 'デモ太郎',
    sender_initial: 'デ',
    avatar_url: '',
    body: 'グループを作成しました',
    created_at: new Date().toISOString(),
    is_mine: true,
    is_read: true,
    is_system: true,
    message_kind: 'text',
    share: null,
  };
  groupStores.set(roomId, {
    room: {
      id: roomId,
      kind: 'group',
      name: displayName,
      members,
      member_count: members.length,
      can_send: true,
      membership_status: 'member',
      invitation: null,
      pending_invites: picked.map((invitee) => ({
        id: nextInvitationId++,
        invitee,
        inviter: me,
        status: 'pending',
      })),
      latest_id: welcome.id,
    },
    messages: [welcome],
  });
  MOCK_GROUP_INBOX.unshift({
    kind: 'group',
    room_id: roomId,
    display_name: displayName,
    subtitle: `メンバー ${members.length}人`,
    status_label: '',
    thumbnail_url: '',
    unread_count: 0,
    is_blocked: false,
    updated_at: welcome.created_at,
    latest_body: welcome.body,
    latest_sender_name: 'あなた',
    partner: null,
    product_id: null,
    spa_path: `/dm/groups/${roomId}`,
  });
  return {
    ok: true,
    room_id: roomId,
    spa_path: `/dm/groups/${roomId}`,
  };
}

export async function mockFetchGroupRoom(
  roomId: number
): Promise<GroupRoomPayload> {
  await delay(45);
  const store = seedGroup(roomId);
  if (store.room.membership_status === 'member') {
    store.messages = store.messages.map((m) =>
      m.is_mine ? m : { ...m, is_read: true }
    );
    const inbox = MOCK_GROUP_INBOX.find((c) => c.room_id === roomId);
    if (inbox) inbox.unread_count = 0;
  }
  const slice =
    store.room.membership_status === 'member'
      ? store.messages.slice(-PAGE_SIZE)
      : [];
  const hasMore =
    store.room.membership_status === 'member' &&
    store.messages.length > PAGE_SIZE;
  return {
    ok: true,
    room: { ...store.room, latest_id: store.messages.at(-1)?.id ?? 0 },
    messages: slice.map((m) => ({ ...m })),
    has_more: hasMore,
    next_before: hasMore ? slice[0]?.id ?? null : null,
  };
}

export async function mockFetchGroupMessages(
  roomId: number,
  opts?: { before?: number; after?: number }
): Promise<DmMessagesPage> {
  await delay(40);
  const store = seedGroup(roomId);
  if (store.room.membership_status !== 'member') {
    return {
      ok: true,
      messages: [],
      latest_id: 0,
      can_send: false,
      has_more: false,
      next_before: null,
    };
  }
  if (opts?.after != null && opts.after > 0) {
    const newer = store.messages.filter((m) => m.id > opts.after!);
    return {
      ok: true,
      messages: newer.map((m) => ({ ...m })),
      latest_id: store.messages.at(-1)?.id ?? 0,
      can_send: store.room.can_send,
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
    has_more: hasMore,
    next_before: hasMore ? slice[0]?.id ?? null : null,
  };
}

export async function mockSendGroupMessage(
  roomId: number,
  body: string,
  replyToId?: number | null
): Promise<DmSendResult> {
  await delay(60);
  const store = seedGroup(roomId);
  if (!store.room.can_send || store.room.membership_status !== 'member') {
    throw new Error('forbidden');
  }
  const trimmed = body.trim();
  if (!trimmed) throw new Error('empty_body');
  let reply_to: ChatMessage['reply_to'] = null;
  if (replyToId != null) {
    const parent = store.messages.find((m) => m.id === replyToId);
    if (parent) {
      reply_to = {
        id: parent.id,
        sender_name: parent.sender_name,
        text_preview: parent.body.slice(0, 80),
      };
    }
  }
  const message: ChatMessage = {
    id: nextGroupMessageId++,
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
    reply_to,
  };
  store.messages.push(message);
  store.room.latest_id = message.id;
  const inbox = MOCK_GROUP_INBOX.find((c) => c.room_id === roomId);
  if (inbox) {
    inbox.latest_body = trimmed;
    inbox.latest_sender_name = 'あなた';
    inbox.updated_at = message.created_at;
    inbox.kind = 'group';
  }
  return { ok: true, message };
}

export async function mockInviteToGroup(
  roomId: number,
  memberIds: number[]
): Promise<GroupInviteResult> {
  await delay(40);
  const store = seedGroup(roomId);
  if (store.room.membership_status !== 'member') {
    throw new Error('forbidden');
  }
  const me = store.room.members.find((m) => m.id === 1) ?? store.room.members[0];
  const invited: number[] = [];
  for (const id of memberIds) {
    if (store.room.members.some((m) => m.id === id)) continue;
    if (store.room.pending_invites.some((p) => p.invitee?.id === id)) continue;
    const invitee = MOCK_CANDIDATES.find((c) => c.id === id);
    if (!invitee) continue;
    const invId = nextInvitationId++;
    store.room.pending_invites.push({
      id: invId,
      invitee,
      inviter: me ?? null,
      status: 'pending',
    });
    invited.push(invId);
  }
  return {
    ok: true,
    invited_count: invited.length,
    invitation_ids: invited,
  };
}

export async function mockAcceptGroupInvitation(
  roomId: number
): Promise<GroupRoomPayload> {
  await delay(45);
  const store = seedGroup(roomId);
  if (store.room.membership_status !== 'pending_invite') {
    throw new Error('not_pending');
  }
  const me: DmAuthor = {
    id: 1,
    username: 'demo_taro',
    display_name: 'デモ太郎',
    avatar_url: '',
    initial: 'デ',
    is_operator_verified: false,
  };
  store.room.members = [...store.room.members, me];
  store.room.member_count = store.room.members.length;
  store.room.can_send = true;
  store.room.membership_status = 'member';
  store.room.invitation = null;
  const joined: ChatMessage = {
    id: nextGroupMessageId++,
    sender_id: 1,
    sender_name: 'デモ太郎',
    sender_initial: 'デ',
    avatar_url: '',
    body: 'グループに参加しました',
    created_at: new Date().toISOString(),
    is_mine: true,
    is_read: true,
    is_system: true,
    message_kind: 'text',
    share: null,
  };
  store.messages.push(joined);
  store.room.latest_id = joined.id;
  const inbox = MOCK_GROUP_INBOX.find((c) => c.room_id === roomId);
  if (inbox) {
    inbox.kind = 'group';
    inbox.status_label = '';
    inbox.subtitle = `メンバー ${store.room.member_count}人`;
    inbox.latest_body = joined.body;
    inbox.updated_at = joined.created_at;
  }
  return mockFetchGroupRoom(roomId);
}

export async function mockDeclineGroupInvitation(
  roomId: number
): Promise<GroupDeclineResult> {
  await delay(35);
  const store = seedGroup(roomId);
  store.room.membership_status = 'none';
  store.room.invitation = null;
  store.room.can_send = false;
  const idx = MOCK_GROUP_INBOX.findIndex((c) => c.room_id === roomId);
  if (idx >= 0) MOCK_GROUP_INBOX.splice(idx, 1);
  return { ok: true, declined: true, spa_path: '/dm' };
}

export async function mockFetchMessageRequests(): Promise<MessageRequestsPayload> {
  await delay(40);
  return {
    ok: true,
    count: mockRequests.length,
    requests: mockRequests.map((r) => ({
      ...r,
      from_user: { ...r.from_user },
    })),
  };
}

export async function mockAcceptMessageRequest(
  roomId: number
): Promise<DmRoomPayload> {
  await delay(45);
  const idx = mockRequests.findIndex((r) => r.room_id === roomId);
  if (idx < 0) throw new Error('not_found');
  const req = mockRequests[idx]!;
  mockRequests.splice(idx, 1);
  const partner = req.from_user;
  const message: ChatMessage = {
    id: nextGroupMessageId++,
    sender_id: partner.id,
    sender_name: partner.display_name,
    sender_initial: partner.initial,
    avatar_url: '',
    body: req.preview || 'メッセージリクエスト',
    created_at: req.updated_at,
    is_mine: false,
    is_read: true,
    message_kind: 'text',
    share: null,
  };
  return {
    ok: true,
    room: {
      id: roomId,
      kind: 'dm',
      partner,
      is_blocked: false,
      can_send: true,
      request_status: 'active',
      message_request: null,
      latest_id: message.id,
    },
    messages: [message],
    has_more: false,
    next_before: null,
  };
}

export async function mockDeclineMessageRequest(
  roomId: number
): Promise<MessageRequestDeclineResult> {
  await delay(35);
  const idx = mockRequests.findIndex((r) => r.room_id === roomId);
  if (idx < 0) throw new Error('not_found');
  mockRequests.splice(idx, 1);
  return { ok: true, declined: true, spa_path: '/dm' };
}

/** Pending request count for inbox badge. */
export function mockMessageRequestCount(): number {
  return mockRequests.length;
}
