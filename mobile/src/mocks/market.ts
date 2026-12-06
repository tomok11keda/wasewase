/**
 * Offline marketplace trade / flea-chat mocks for Expo Go.
 * Never hits production. No payment flow.
 */

import {
  MOCK_PRODUCTS,
  MOCK_USERS,
  type FleaProductCard,
  type SearchAuthor,
} from '@/src/mocks/studentLife';

export type TradeChatMessage = {
  id: number;
  sender_id: number | null;
  sender_name: string;
  body: string;
  created_at: string;
  is_mine: boolean;
  is_system: boolean;
  sender_is_operator_verified?: boolean | null;
};

export type TradeChatRoom = {
  id: number;
  deal_status: string;
  is_seller: boolean;
  can_confirm_trade: boolean;
  can_complete_handover: boolean;
  can_send_message: boolean;
  trade_status_label: string;
  product: FleaProductCard;
  partner: SearchAuthor | null;
  buyer: SearchAuthor | null;
  product_thumbnail_url: string;
};

export type TradeInboxItem = {
  kind:
    | 'dm'
    | 'group'
    | 'group_invite'
    | 'trade'
    | 'course'
    | 'recruiting'
    | 'recruiting_invite';
  room_id: number;
  display_name: string;
  subtitle: string;
  status_label: string;
  thumbnail_url: string;
  unread_count: number;
  is_blocked: boolean;
  updated_at: string;
  latest_body: string;
  latest_sender_name: string;
  partner: SearchAuthor | null;
  product_id: number | null;
  spa_path: string;
};

export type TradeInboxResponse = {
  ok: boolean;
  tab: string;
  tab_counts: Record<string, number>;
  message_request_count: number;
  conversations: TradeInboxItem[];
};

type MockRoomState = {
  room: TradeChatRoom;
  messages: TradeChatMessage[];
  productId: number;
};

const MOCK_BUYER: SearchAuthor = {
  id: 99,
  username: 'mock_buyer',
  display_name: 'モック購入者',
  avatar_url: '',
  initial: 'モ',
  bio: 'Expo Go 用モック',
  department: '政治経済学部',
  grade: '2年',
  created_at: '2025-04-01T00:00:00+09:00',
};

let nextRoomId = 9001;
let nextMessageId = 1;
const rooms = new Map<number, MockRoomState>();

function delay(ms = 140): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function nowIso(): string {
  return new Date().toISOString();
}

function productCard(pk: number): FleaProductCard {
  const card = MOCK_PRODUCTS.find((p) => p.id === pk);
  if (!card) {
    throw Object.assign(new Error('商品が見つかりません'), {
      status: 404,
      code: 'not_found',
    });
  }
  return { ...card, seller: { ...card.seller } };
}

function labelFor(dealStatus: string, product: FleaProductCard): string {
  if (product.is_sold) return '取引完了';
  if (dealStatus === 'confirmed' || product.is_pending) return '取引確定';
  if (dealStatus === 'negotiating') return '相談中';
  if (dealStatus === 'closed') return 'クローズ';
  return dealStatus;
}

function refreshFlags(state: MockRoomState, viewerIsSeller: boolean): void {
  const product = state.room.product;
  const deal = state.room.deal_status;
  state.room.is_seller = viewerIsSeller;
  // Expo Go mock: expose seller action flags so a single mock login can
  // walk negotiate → confirm → handover without role switching.
  state.room.can_confirm_trade =
    deal === 'negotiating' && product.is_available && !product.is_sold;
  state.room.can_complete_handover =
    (deal === 'confirmed' || product.is_pending) && !product.is_sold;
  state.room.can_send_message = !(product.is_sold || deal === 'closed');
  state.room.trade_status_label = labelFor(deal, product);
}

function pushSystem(state: MockRoomState, body: string): void {
  state.messages.push({
    id: nextMessageId++,
    sender_id: null,
    sender_name: 'システム',
    body,
    created_at: nowIso(),
    is_mine: false,
    is_system: true,
  });
}

function ensureSeedRooms(): void {
  if (rooms.size > 0) return;
  const product = productCard(503);
  const roomId = nextRoomId++;
  const state: MockRoomState = {
    productId: product.id,
    room: {
      id: roomId,
      deal_status: 'confirmed',
      is_seller: false,
      can_confirm_trade: false,
      can_complete_handover: false,
      can_send_message: true,
      trade_status_label: '取引確定',
      product: {
        ...product,
        is_pending: true,
        is_available: false,
        status: 'pending',
      },
      partner: product.seller,
      buyer: MOCK_BUYER,
      product_thumbnail_url: '',
    },
    messages: [
      {
        id: nextMessageId++,
        sender_id: null,
        sender_name: 'システム',
        body: '取引が開始されました。受け渡し場所を相談しましょう。',
        created_at: '2026-03-01T12:00:00+09:00',
        is_mine: false,
        is_system: true,
      },
      {
        id: nextMessageId++,
        sender_id: MOCK_BUYER.id,
        sender_name: MOCK_BUYER.display_name,
        body: '早稲田キャンパスで受け取りたいです。',
        created_at: '2026-03-01T12:05:00+09:00',
        is_mine: true,
        is_system: false,
      },
      {
        id: nextMessageId++,
        sender_id: product.seller.id,
        sender_name: product.seller.display_name,
        body: '了解です。明日の昼休みでどうでしょう？',
        created_at: '2026-03-01T12:10:00+09:00',
        is_mine: false,
        is_system: false,
      },
    ],
  };
  refreshFlags(state, false);
  rooms.set(roomId, state);
}

function findRoomForProductBuyer(productId: number): MockRoomState | undefined {
  for (const state of rooms.values()) {
    if (state.productId === productId && state.room.deal_status !== 'closed') {
      return state;
    }
  }
  return undefined;
}

function createRoom(
  productId: number,
  dealStatus: 'negotiating' | 'confirmed',
  systemBody: string
): MockRoomState {
  const product = productCard(productId);
  if (dealStatus === 'confirmed') {
    product.is_pending = true;
    product.is_available = false;
    product.is_sold = false;
    product.status = 'pending';
  }
  const roomId = nextRoomId++;
  const state: MockRoomState = {
    productId,
    room: {
      id: roomId,
      deal_status: dealStatus,
      is_seller: false,
      can_confirm_trade: false,
      can_complete_handover: false,
      can_send_message: true,
      trade_status_label: labelFor(dealStatus, product),
      product,
      partner: product.seller,
      buyer: MOCK_BUYER,
      product_thumbnail_url: '',
    },
    messages: [],
  };
  pushSystem(state, systemBody);
  refreshFlags(state, false);
  rooms.set(roomId, state);

  // Keep list card status in sync for available → pending purchases.
  const listCard = MOCK_PRODUCTS.find((p) => p.id === productId);
  if (listCard && dealStatus === 'confirmed') {
    listCard.is_pending = true;
    listCard.is_available = false;
    listCard.status = 'pending';
  }
  return state;
}

export async function mockPurchaseProduct(
  pk: number
): Promise<{ ok: true; room_id: number }> {
  await delay();
  ensureSeedRooms();
  const product = productCard(pk);
  if (product.is_sold) {
    throw Object.assign(new Error('sold'), { status: 400, code: 'sold' });
  }
  if (product.is_pending || !product.is_available) {
    throw Object.assign(new Error('pending'), { status: 400, code: 'pending' });
  }
  const existing = findRoomForProductBuyer(pk);
  if (existing && existing.room.deal_status === 'confirmed') {
    return { ok: true, room_id: existing.room.id };
  }
  const state = createRoom(
    pk,
    'confirmed',
    '即決購入が成立しました。受け渡しを相談してください。'
  );
  return { ok: true, room_id: state.room.id };
}

export async function mockStartProductChat(
  pk: number
): Promise<{ ok: true; room_id: number; created: boolean }> {
  await delay();
  ensureSeedRooms();
  const product = productCard(pk);
  if (product.is_sold) {
    throw Object.assign(new Error('sold'), { status: 400, code: 'sold' });
  }
  const existing = findRoomForProductBuyer(pk);
  if (existing) {
    return { ok: true, room_id: existing.room.id, created: false };
  }
  if (!product.is_available) {
    throw Object.assign(new Error('pending'), { status: 400, code: 'pending' });
  }
  const state = createRoom(
    pk,
    'negotiating',
    '相談チャットが開始されました。'
  );
  return { ok: true, room_id: state.room.id, created: true };
}

export async function mockFetchTradeRoom(
  roomPk: number
): Promise<{ ok: true; room: TradeChatRoom }> {
  await delay();
  ensureSeedRooms();
  const state = rooms.get(roomPk);
  if (!state) {
    throw Object.assign(new Error('forbidden'), {
      status: 403,
      code: 'forbidden',
    });
  }
  // Default viewer = buyer (mock login user). Seller actions still work when
  // flags are flipped via confirm/handover paths that set is_seller.
  refreshFlags(state, state.room.is_seller);
  return { ok: true, room: { ...state.room, product: { ...state.room.product } } };
}

export async function mockFetchTradeMessages(
  roomPk: number,
  params: { before?: number; after?: number } = {}
): Promise<{
  messages: TradeChatMessage[];
  latest_id: number;
  has_more?: boolean;
  next_before?: number | null;
}> {
  await delay(80);
  ensureSeedRooms();
  const state = rooms.get(roomPk);
  if (!state) {
    throw Object.assign(new Error('forbidden'), {
      status: 403,
      code: 'forbidden',
    });
  }
  let messages = [...state.messages];
  if (params.after != null) {
    messages = messages.filter((m) => m.id > params.after!);
  } else if (params.before != null) {
    messages = messages.filter((m) => m.id < params.before!);
  }
  const latest_id = state.messages.reduce(
    (max, m) => Math.max(max, m.id),
    0
  );
  return {
    messages,
    latest_id,
    has_more: false,
    next_before: null,
  };
}

export async function mockSendTradeMessage(
  roomPk: number,
  body: string
): Promise<{ ok: true; message: TradeChatMessage }> {
  await delay(80);
  ensureSeedRooms();
  const state = rooms.get(roomPk);
  if (!state) {
    throw Object.assign(new Error('forbidden'), {
      status: 403,
      code: 'forbidden',
    });
  }
  if (!state.room.can_send_message) {
    throw Object.assign(new Error('closed'), { status: 400, code: 'closed' });
  }
  const trimmed = body.trim();
  if (!trimmed) {
    throw Object.assign(new Error('empty'), { status: 400, code: 'empty' });
  }
  const message: TradeChatMessage = {
    id: nextMessageId++,
    sender_id: MOCK_BUYER.id,
    sender_name: MOCK_BUYER.display_name,
    body: trimmed,
    created_at: nowIso(),
    is_mine: true,
    is_system: false,
  };
  state.messages.push(message);
  return { ok: true, message };
}

export async function mockConfirmTrade(
  roomPk: number
): Promise<{ ok: true; room: TradeChatRoom }> {
  await delay();
  ensureSeedRooms();
  const state = rooms.get(roomPk);
  if (!state) {
    throw Object.assign(new Error('forbidden'), {
      status: 403,
      code: 'forbidden',
    });
  }
  // Mock: allow confirm as if seller so Expo Go can exercise the action.
  state.room.is_seller = true;
  state.room.deal_status = 'confirmed';
  state.room.product.is_pending = true;
  state.room.product.is_available = false;
  state.room.product.status = 'pending';
  const listCard = MOCK_PRODUCTS.find((p) => p.id === state.productId);
  if (listCard) {
    listCard.is_pending = true;
    listCard.is_available = false;
    listCard.status = 'pending';
  }
  pushSystem(state, '出品者が取引を開始しました。');
  refreshFlags(state, true);
  return { ok: true, room: { ...state.room, product: { ...state.room.product } } };
}

export async function mockCompleteHandover(
  roomPk: number
): Promise<{
  ok: true;
  room: TradeChatRoom;
  product_status: string;
}> {
  await delay();
  ensureSeedRooms();
  const state = rooms.get(roomPk);
  if (!state) {
    throw Object.assign(new Error('forbidden'), {
      status: 403,
      code: 'forbidden',
    });
  }
  state.room.is_seller = true;
  state.room.deal_status = 'closed';
  state.room.product.is_sold = true;
  state.room.product.is_pending = false;
  state.room.product.is_available = false;
  state.room.product.status = 'sold';
  const listCard = MOCK_PRODUCTS.find((p) => p.id === state.productId);
  if (listCard) {
    listCard.is_sold = true;
    listCard.is_pending = false;
    listCard.is_available = false;
    listCard.status = 'sold';
  }
  pushSystem(state, '受け渡しが完了し、取引が終了しました。');
  refreshFlags(state, true);
  return {
    ok: true,
    room: { ...state.room, product: { ...state.room.product } },
    product_status: 'sold',
  };
}

export async function mockFetchTradeInbox(): Promise<TradeInboxResponse> {
  await delay();
  ensureSeedRooms();
  const conversations: TradeInboxItem[] = [];
  for (const state of rooms.values()) {
    const latest = state.messages[state.messages.length - 1];
    conversations.push({
      kind: 'trade',
      room_id: state.room.id,
      display_name: state.room.product.name,
      subtitle: state.room.partner?.display_name || '相手',
      status_label: state.room.trade_status_label,
      thumbnail_url: '',
      unread_count: 0,
      is_blocked: false,
      updated_at: latest?.created_at || nowIso(),
      latest_body: latest?.body || '',
      latest_sender_name: latest?.sender_name || '',
      partner: state.room.partner,
      product_id: state.productId,
      spa_path: `/flea/chats/${state.room.id}`,
    });
  }
  conversations.sort((a, b) => (a.updated_at < b.updated_at ? 1 : -1));
  return {
    ok: true,
    tab: 'trade',
    tab_counts: { trade: conversations.length, all: conversations.length },
    message_request_count: 0,
    conversations,
  };
}

export type ExhibitMetaPayload = {
  faculty_choices: { value: string; label: string }[];
  campus_choices: { value: string; label: string }[];
};

export type CreateListingInput = {
  name: string;
  price: number;
  handover_campus: string;
  description?: string;
  course_name?: string;
  professor_name?: string;
  faculty?: string;
  image?: { uri: string; name?: string | null; type?: string | null } | null;
};

let nextProductId = 5600;

export async function mockFetchExhibitMeta(): Promise<ExhibitMetaPayload> {
  await delay(40);
  return {
    faculty_choices: [
      { value: '', label: '学部を選択（任意）' },
      { value: '政治経済学部', label: '政治経済学部' },
      { value: '法学部', label: '法学部' },
      { value: '創造理工学部', label: '創造理工学部' },
      { value: 'その他', label: 'その他' },
    ],
    campus_choices: [
      { value: '', label: 'キャンパスを選択' },
      { value: 'waseda', label: '早稲田キャンパス' },
      { value: 'toyama', label: '戸山キャンパス' },
      { value: 'nishi_waseda', label: '西早稲田キャンパス' },
      { value: 'tokorozawa', label: '所沢キャンパス' },
      { value: 'other', label: 'その他・要相談' },
    ],
  };
}

export async function mockCreateListing(
  input: CreateListingInput
): Promise<{ ok: true; product: FleaProductCard }> {
  await delay(80);
  if (!input.name.trim()) {
    throw Object.assign(new Error('validation_failed'), {
      status: 400,
      code: 'validation_failed',
    });
  }
  if (!input.handover_campus) {
    throw Object.assign(new Error('validation_failed'), {
      status: 400,
      code: 'validation_failed',
    });
  }
  if (!input.image?.uri) {
    throw Object.assign(new Error('validation_failed'), {
      status: 400,
      code: 'validation_failed',
    });
  }
  const campusLabel =
    (
      await mockFetchExhibitMeta()
    ).campus_choices.find((c) => c.value === input.handover_campus)?.label ||
    input.handover_campus;
  const product: FleaProductCard = {
    id: nextProductId++,
    name: input.name.trim(),
    price: Number(input.price) || 0,
    status: 'available',
    is_sold: false,
    is_pending: false,
    is_available: true,
    faculty: input.faculty || '',
    handover_campus: input.handover_campus,
    handover_campus_label: campusLabel,
    course_name: input.course_name || '',
    professor_name: input.professor_name || '',
    created_at: new Date().toISOString(),
    created_at_label: 'たった今',
    image_url: input.image.uri,
    seller: {
      id: 1,
      username: 'demo_taro',
      display_name: 'デモ太郎',
      avatar_url: '',
      initial: 'デ',
    },
    description: input.description || '',
    like_count: 0,
  };
  MOCK_PRODUCTS.unshift(product);
  return { ok: true, product };
}

export async function mockDeleteListing(
  pk: number
): Promise<{ ok: true }> {
  await delay(60);
  const idx = MOCK_PRODUCTS.findIndex((p) => p.id === pk);
  if (idx < 0) {
    throw Object.assign(new Error('not_found'), { status: 404, code: 'not_found' });
  }
  const product = MOCK_PRODUCTS[idx];
  if (product.seller?.id !== 1) {
    throw Object.assign(new Error('forbidden'), { status: 403, code: 'forbidden' });
  }
  if (product.is_pending || product.is_sold) {
    throw Object.assign(new Error('has_active_trade'), {
      status: 400,
      code: 'has_active_trade',
    });
  }
  MOCK_PRODUCTS.splice(idx, 1);
  return { ok: true };
}

/** Test helper — reset mutable market state. */
export function resetMockMarket(): void {
  rooms.clear();
  nextRoomId = 9001;
  nextMessageId = 1;
  // Restore product 503 pending seed state if mutated.
  const hub = MOCK_PRODUCTS.find((p) => p.id === 503);
  if (hub) {
    hub.is_sold = false;
    hub.is_pending = true;
    hub.is_available = false;
    hub.status = 'pending';
  }
  const micro = MOCK_PRODUCTS.find((p) => p.id === 501);
  if (micro) {
    micro.is_sold = false;
    micro.is_pending = false;
    micro.is_available = true;
    micro.status = 'available';
  }
  const notes = MOCK_PRODUCTS.find((p) => p.id === 502);
  if (notes) {
    notes.is_sold = false;
    notes.is_pending = false;
    notes.is_available = true;
    notes.status = 'available';
  }
  void MOCK_USERS;
}
