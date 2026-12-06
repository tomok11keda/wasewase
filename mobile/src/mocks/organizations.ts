/**
 * Offline organization / recruiting-chat mocks for Expo Go.
 * Never hits production.
 */

import type { TimelinePost } from '@/src/api/timelineTypes';

export type OrganizationCard = {
  id: number;
  name: string;
  slug: string;
  avatar_url: string;
  category?: string;
  is_verified: boolean;
  my_role?: string | null;
  can_manage?: boolean;
  created_at?: string;
};

export type RecruitingChatSummary = {
  id: number;
  name: string;
  description?: string;
  join_mode: string;
  listing_status: string;
  visibility?: string;
  posting_mode?: string;
  is_active: boolean;
  membership_status: string;
  viewer_state?: string;
  can_join: boolean;
  can_apply: boolean;
  can_leave?: boolean;
  can_withdraw?: boolean;
  can_manage: boolean;
  can_send?: boolean;
  room_id: number | null;
  member_count: number;
  pending_count?: number | null;
};

export type OrganizationProfilePayload = {
  ok: true;
  organization: {
    id: number;
    name: string;
    slug: string;
    description: string;
    avatar_url: string;
    category: string;
    instagram_url: string;
    website_url: string;
    is_verified: boolean;
    links: { id?: number; label: string; url: string }[];
  };
  can_manage: boolean;
  my_role: string | null;
  recruiting_chat: RecruitingChatSummary | null;
  recruiting_chats: RecruitingChatSummary[];
};

export type OrganizationPostsPayload = {
  ok: true;
  posts: TimelinePost[];
  has_more: boolean;
  next_offset: number;
  total_count: number;
  preview?: boolean;
  unpublished?: boolean;
  scope?: string;
};

export type OrganizationEventCard = {
  id: number;
  title: string;
  status: string;
  starts_at: string;
  ends_at: string | null;
  location: string;
  description?: string;
  registration_count?: number;
  viewer_registration_status?: string | null;
};

export type OrganizationEventsPayload = {
  ok: true;
  events: OrganizationEventCard[];
  has_more?: boolean;
  next_offset?: number;
  total_count?: number;
};

export type MeOrganizationsPayload = {
  ok: true;
  organizations: OrganizationCard[];
};

export type RecruitingJoinResult = {
  ok: true;
  application_id: number;
  application_status: string;
  recruiting_chat: RecruitingChatSummary;
};

export type RecruitingChatMessage = {
  id: number;
  sender_id: number | null;
  sender_name: string;
  body: string;
  created_at: string;
  is_mine: boolean;
  is_system?: boolean;
};

export type RecruitingRoomPayload = {
  ok: true;
  room: {
    id: number;
    kind: string;
    name: string;
    can_send: boolean;
    latest_id: number;
    member_count: number;
    viewer_role: string;
    organization_id: number;
    organization_slug: string;
    organization_name: string;
    membership_status: string;
  };
  recruiting_chat: RecruitingChatSummary;
  messages: RecruitingChatMessage[];
  has_more?: boolean;
  next_before?: number | null;
};

const MOCK_ORGS: OrganizationCard[] = [
  {
    id: 101,
    name: 'わせわせサークル',
    slug: 'wase-circle',
    avatar_url: '',
    category: 'circle',
    is_verified: true,
    my_role: 'member',
    can_manage: false,
    created_at: '2024-04-01T00:00:00+09:00',
  },
  {
    id: 102,
    name: '早稲田テック部',
    slug: 'waseda-tech',
    avatar_url: '',
    category: 'circle',
    is_verified: false,
    my_role: null,
    can_manage: false,
    created_at: '2024-05-01T00:00:00+09:00',
  },
  {
    id: 103,
    name: 'キャンパスフェス実行委員会',
    slug: 'campus-fes',
    avatar_url: '',
    category: 'committee',
    is_verified: true,
    my_role: 'admin',
    can_manage: true,
    created_at: '2023-09-01T00:00:00+09:00',
  },
];

const chatBySlug = new Map<string, RecruitingChatSummary>([
  [
    'wase-circle',
    {
      id: 501,
      name: '新歓チャット',
      description: 'サークル活動の質問はこちら',
      join_mode: 'open',
      listing_status: 'open',
      visibility: 'public',
      posting_mode: 'all',
      is_active: true,
      membership_status: 'none',
      viewer_state: 'none',
      can_join: true,
      can_apply: false,
      can_leave: false,
      can_manage: false,
      can_send: false,
      room_id: null,
      member_count: 24,
    },
  ],
  [
    'waseda-tech',
    {
      id: 502,
      name: 'テック部ラウンジ',
      description: '開発・勉強会の連絡',
      join_mode: 'approval',
      listing_status: 'open',
      visibility: 'public',
      posting_mode: 'all',
      is_active: true,
      membership_status: 'none',
      viewer_state: 'none',
      can_join: false,
      can_apply: true,
      can_leave: false,
      can_manage: false,
      can_send: false,
      room_id: null,
      member_count: 12,
    },
  ],
  [
    'campus-fes',
    {
      id: 503,
      name: '実行委員チャット',
      description: '運営連絡用',
      join_mode: 'open',
      listing_status: 'open',
      visibility: 'public',
      posting_mode: 'all',
      is_active: true,
      membership_status: 'member',
      viewer_state: 'member',
      can_join: false,
      can_apply: false,
      can_leave: true,
      can_manage: true,
      can_send: true,
      room_id: 9001,
      member_count: 8,
    },
  ],
]);

const roomMessages = new Map<number, RecruitingChatMessage[]>([
  [
    9001,
    [
      {
        id: 1,
        sender_id: 2,
        sender_name: '運営',
        body: '今週の打合せは水曜18時です。',
        created_at: new Date(Date.now() - 3600_000).toISOString(),
        is_mine: false,
      },
      {
        id: 2,
        sender_id: 1,
        sender_name: 'デモ太郎',
        body: '了解です！',
        created_at: new Date(Date.now() - 1800_000).toISOString(),
        is_mine: true,
      },
    ],
  ],
]);

let nextMsgId = 100;
let nextAppId = 700;

function delay(ms = 120): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function findOrg(slug: string): OrganizationCard | undefined {
  return MOCK_ORGS.find((o) => o.slug === slug);
}

export function listMockOrganizationsForSearch(q: string): OrganizationCard[] {
  const query = q.trim().toLowerCase();
  if (!query) return [];
  return MOCK_ORGS.filter(
    (o) =>
      o.name.toLowerCase().includes(query) ||
      o.slug.toLowerCase().includes(query)
  );
}

export async function mockFetchMeOrganizations(): Promise<MeOrganizationsPayload> {
  await delay();
  return {
    ok: true,
    organizations: MOCK_ORGS.filter((o) => o.can_manage || o.my_role),
  };
}

export async function mockFetchOrganizationDetail(
  slug: string
): Promise<OrganizationProfilePayload> {
  await delay();
  const org = findOrg(slug);
  if (!org) {
    throw Object.assign(new Error('not_found'), { status: 404, code: 'not_found' });
  }
  const chat = chatBySlug.get(slug) ?? null;
  return {
    ok: true,
    organization: {
      id: org.id,
      name: org.name,
      slug: org.slug,
      description: `${org.name}の紹介文（モック）。活動・イベント・募集情報を確認できます。`,
      avatar_url: org.avatar_url,
      category: org.category || 'circle',
      instagram_url: '',
      website_url: '',
      is_verified: org.is_verified,
      links: [],
    },
    can_manage: Boolean(org.can_manage),
    my_role: org.my_role ?? null,
    recruiting_chat: chat,
    recruiting_chats: chat ? [chat] : [],
  };
}

export async function mockFetchOrganizationPosts(
  slug: string
): Promise<OrganizationPostsPayload> {
  await delay();
  const org = findOrg(slug);
  if (!org) {
    throw Object.assign(new Error('not_found'), { status: 404, code: 'not_found' });
  }
  const posts: TimelinePost[] = [
    {
      id: 8100 + org.id,
      body: `【${org.name}】今週の活動案内です。興味のある方は募集チャットへどうぞ。`,
      created_at: new Date(Date.now() - 7200_000).toISOString(),
      course_name: '',
      professor_name: '',
      faculty: '',
      image_url: null,
      like_count: 3,
      comment_count: 1,
      quote_count: 0,
      view_count: 40,
      user_has_liked: false,
      user_has_bookmarked: false,
      can_delete: false,
      author: null,
      organization: {
        id: org.id,
        name: org.name,
        slug: org.slug,
        avatar_url: org.avatar_url,
        is_verified: org.is_verified,
      },
    },
  ];
  return {
    ok: true,
    posts,
    has_more: false,
    next_offset: 0,
    total_count: posts.length,
    scope: 'public',
  };
}

export async function mockFetchOrganizationEvents(
  slug: string
): Promise<OrganizationEventsPayload> {
  await delay();
  const org = findOrg(slug);
  if (!org) {
    throw Object.assign(new Error('not_found'), { status: 404, code: 'not_found' });
  }
  return {
    ok: true,
    events: [
      {
        id: 9100 + org.id,
        title: `${org.name} 新歓イベント`,
        status: 'published',
        starts_at: new Date(Date.now() + 86400_000 * 3).toISOString(),
        ends_at: null,
        location: '学生会館 3F',
        description: '気軽に参加してください（モック）',
        registration_count: 12,
        viewer_registration_status: null,
      },
    ],
    has_more: false,
    next_offset: 0,
    total_count: 1,
  };
}

export async function mockJoinRecruitingChat(
  slug: string,
  chatId?: number
): Promise<RecruitingJoinResult> {
  await delay();
  const chat = chatBySlug.get(slug);
  if (!chat || (chatId != null && chat.id !== chatId)) {
    throw Object.assign(new Error('not_found'), { status: 404, code: 'not_found' });
  }
  const openJoin = chat.join_mode === 'open';
  const next: RecruitingChatSummary = {
    ...chat,
    membership_status: openJoin ? 'member' : 'pending',
    viewer_state: openJoin ? 'member' : 'pending',
    can_join: false,
    can_apply: false,
    can_leave: openJoin,
    can_withdraw: !openJoin,
    can_send: openJoin,
    room_id: openJoin ? chat.room_id || 9000 + chat.id : null,
    member_count: openJoin ? chat.member_count + 1 : chat.member_count,
  };
  chatBySlug.set(slug, next);
  if (openJoin && next.room_id && !roomMessages.has(next.room_id)) {
    roomMessages.set(next.room_id, [
      {
        id: nextMsgId++,
        sender_id: null,
        sender_name: 'システム',
        body: 'チャットに参加しました。',
        created_at: new Date().toISOString(),
        is_mine: false,
        is_system: true,
      },
    ]);
  }
  return {
    ok: true,
    application_id: nextAppId++,
    application_status: openJoin ? 'approved' : 'pending',
    recruiting_chat: next,
  };
}

export async function mockLeaveRecruitingChat(
  slug: string,
  chatId?: number
): Promise<{ ok: true; left: boolean; recruiting_chat: RecruitingChatSummary }> {
  await delay();
  const chat = chatBySlug.get(slug);
  if (!chat || (chatId != null && chat.id !== chatId)) {
    throw Object.assign(new Error('not_found'), { status: 404, code: 'not_found' });
  }
  const next: RecruitingChatSummary = {
    ...chat,
    membership_status: 'none',
    viewer_state: 'none',
    can_join: chat.join_mode === 'open',
    can_apply: chat.join_mode === 'approval',
    can_leave: false,
    can_withdraw: false,
    can_send: false,
    room_id: null,
    member_count: Math.max(0, chat.member_count - 1),
  };
  chatBySlug.set(slug, next);
  return { ok: true, left: true, recruiting_chat: next };
}

export async function mockFetchRecruitingRoom(
  roomPk: number
): Promise<RecruitingRoomPayload> {
  await delay();
  const entry = [...chatBySlug.entries()].find(([, c]) => c.room_id === roomPk);
  if (!entry) {
    throw Object.assign(new Error('forbidden'), { status: 403, code: 'forbidden' });
  }
  const [slug, chat] = entry;
  const org = findOrg(slug)!;
  const messages = roomMessages.get(roomPk) ?? [];
  return {
    ok: true,
    room: {
      id: roomPk,
      kind: 'recruiting',
      name: chat.name,
      can_send: Boolean(chat.can_send),
      latest_id: messages.length ? messages[messages.length - 1].id : 0,
      member_count: chat.member_count,
      viewer_role: chat.can_manage ? 'manager' : 'member',
      organization_id: org.id,
      organization_slug: org.slug,
      organization_name: org.name,
      membership_status: 'joined',
    },
    recruiting_chat: chat,
    messages: [...messages].reverse(),
    has_more: false,
    next_before: null,
  };
}

export async function mockFetchRecruitingMessages(
  roomPk: number,
  params: { before?: number; after?: number } = {}
): Promise<{
  ok: true;
  messages: RecruitingChatMessage[];
  has_more?: boolean;
  next_before?: number | null;
}> {
  await delay();
  let messages = [...(roomMessages.get(roomPk) ?? [])];
  if (params.before != null) {
    messages = messages.filter((m) => m.id < params.before!);
  }
  if (params.after != null) {
    messages = messages.filter((m) => m.id > params.after!);
  }
  return {
    ok: true,
    messages: messages.reverse(),
    has_more: false,
    next_before: null,
  };
}

export async function mockSendRecruitingMessage(
  roomPk: number,
  body: string
): Promise<RecruitingChatMessage> {
  await delay();
  const list = roomMessages.get(roomPk);
  if (!list) {
    throw Object.assign(new Error('forbidden'), { status: 403, code: 'forbidden' });
  }
  const message: RecruitingChatMessage = {
    id: nextMsgId++,
    sender_id: 1,
    sender_name: 'デモ太郎',
    body: body.trim(),
    created_at: new Date().toISOString(),
    is_mine: true,
  };
  list.push(message);
  return message;
}
