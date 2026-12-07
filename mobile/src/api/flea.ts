/**
 * Flea market + trade chat API.
 * List/detail: `/api/v1/flea/…`
 * Trades: purchase / chat / confirm / handover (cash handover only).
 * Trade list reuses `GET /api/v1/dm/inbox/?tab=trade`.
 */

import { apiRequest } from '@/src/api/client';
import { apiConfig } from '@/src/api/config';
import {
  mockCompleteHandover,
  mockConfirmTrade,
  mockCreateListing,
  mockDeleteListing,
  mockFetchExhibitMeta,
  mockFetchTradeInbox,
  mockFetchTradeMessages,
  mockFetchTradeRoom,
  mockPurchaseProduct,
  mockSendTradeMessage,
  mockStartProductChat,
  type CreateListingInput,
  type ExhibitMetaPayload,
  type TradeChatMessage,
  type TradeChatRoom,
  type TradeInboxResponse,
} from '@/src/mocks/market';
import {
  mockFleaList,
  mockFleaProduct,
  type FleaListResponse,
  type FleaProductCard,
  type FleaProductDetail,
} from '@/src/mocks/studentLife';

function useMock(): boolean {
  return apiConfig.useNativeAuthMock || !apiConfig.allowLiveNetwork;
}

export type { FleaListResponse, FleaProductCard, FleaProductDetail };
export type {
  CreateListingInput,
  ExhibitMetaPayload,
  TradeChatMessage,
  TradeChatRoom,
  TradeInboxResponse,
};

export async function fetchExhibitMeta(
  options?: { signal?: AbortSignal }
): Promise<ExhibitMetaPayload> {
  if (useMock()) {
    return mockFetchExhibitMeta();
  }
  return apiRequest<ExhibitMetaPayload>({
    method: 'GET',
    path: '/api/v1/flea/products/',
    signal: options?.signal,
  });
}

export async function createListing(
  input: CreateListingInput
): Promise<{ ok: true; product: FleaProductCard }> {
  if (useMock()) {
    return mockCreateListing(input);
  }
  if (!input.image?.uri) {
    throw Object.assign(new Error('validation_failed'), {
      status: 400,
      code: 'validation_failed',
      message: '画像は必須です',
    });
  }
  const form = new FormData();
  form.append('name', input.name);
  form.append('price', String(input.price));
  form.append('handover_campus', input.handover_campus);
  if (input.description) form.append('description', input.description);
  if (input.course_name) form.append('course_name', input.course_name);
  if (input.professor_name) form.append('professor_name', input.professor_name);
  if (input.faculty) form.append('faculty', input.faculty);
  form.append('image', {
    uri: input.image.uri,
    name: input.image.name || 'product.jpg',
    type: input.image.type || 'image/jpeg',
  } as unknown as Blob);
  return apiRequest<{ ok: true; product: FleaProductCard }>({
    method: 'POST',
    path: '/api/v1/flea/products/',
    formData: form,
  });
}

export async function deleteListing(pk: number): Promise<{ ok: true }> {
  if (useMock()) {
    return mockDeleteListing(pk);
  }
  return apiRequest<{ ok: true }>({
    method: 'POST',
    path: `/api/v1/flea/products/${pk}/delete/`,
  });
}

export async function fetchFleaList(
  params: { q?: string; feed?: string } = {},
  options?: { signal?: AbortSignal }
): Promise<FleaListResponse> {
  if (useMock()) {
    return mockFleaList(params.q ?? '');
  }

  const qs = new URLSearchParams();
  if (params.q) qs.set('q', params.q);
  if (params.feed) qs.set('feed', params.feed);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiRequest<FleaListResponse>({
    method: 'GET',
    path: `/api/v1/flea/${suffix}`,
    signal: options?.signal,
  });
}

export async function fetchFleaProduct(
  pk: number,
  options?: { signal?: AbortSignal }
): Promise<{ ok: true; product: FleaProductDetail }> {
  if (useMock()) {
    return mockFleaProduct(pk);
  }
  return apiRequest<{ ok: true; product: FleaProductDetail }>({
    method: 'GET',
    path: `/api/v1/flea/products/${pk}/`,
    signal: options?.signal,
  });
}

export async function purchaseProduct(
  pk: number
): Promise<{ ok: true; room_id: number }> {
  if (useMock()) {
    return mockPurchaseProduct(pk);
  }
  const data = await apiRequest<{ ok: boolean; room_id: number; error?: string }>(
    {
      method: 'POST',
      path: `/api/v1/flea/products/${pk}/purchase/`,
    }
  );
  if (!data.ok || data.room_id == null) {
    throw new Error(data.error || 'purchase_failed');
  }
  return { ok: true, room_id: data.room_id };
}

export async function startChat(
  pk: number
): Promise<{ ok: true; room_id: number; created: boolean }> {
  if (useMock()) {
    return mockStartProductChat(pk);
  }
  const data = await apiRequest<{
    ok: boolean;
    room_id: number;
    created?: boolean;
    error?: string;
  }>({
    method: 'POST',
    path: `/api/v1/flea/products/${pk}/chat/start/`,
  });
  if (!data.ok || data.room_id == null) {
    throw new Error(data.error || 'chat_start_failed');
  }
  return {
    ok: true,
    room_id: data.room_id,
    created: Boolean(data.created),
  };
}

export async function fetchTradeRoom(
  roomPk: number,
  options?: { signal?: AbortSignal }
): Promise<{ ok: true; room: TradeChatRoom }> {
  if (useMock()) {
    return mockFetchTradeRoom(roomPk);
  }
  return apiRequest<{ ok: true; room: TradeChatRoom }>({
    method: 'GET',
    path: `/api/v1/flea/chats/${roomPk}/`,
    signal: options?.signal,
  });
}

export async function fetchTradeMessages(
  roomPk: number,
  params: { before?: number; after?: number } = {},
  options?: { signal?: AbortSignal }
): Promise<{
  messages: TradeChatMessage[];
  latest_id: number;
  has_more?: boolean;
  next_before?: number | null;
}> {
  if (useMock()) {
    return mockFetchTradeMessages(roomPk, params);
  }
  const qs = new URLSearchParams();
  if (params.before != null) qs.set('before', String(params.before));
  if (params.after != null) qs.set('after', String(params.after));
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiRequest<{
    messages: TradeChatMessage[];
    latest_id: number;
    has_more?: boolean;
    next_before?: number | null;
  }>({
    method: 'GET',
    path: `/api/v1/flea/chats/${roomPk}/messages/${suffix}`,
    signal: options?.signal,
  });
}

export async function sendTradeMessage(
  roomPk: number,
  body: string
): Promise<TradeChatMessage> {
  if (useMock()) {
    const data = await mockSendTradeMessage(roomPk, body);
    return data.message;
  }
  const data = await apiRequest<{
    ok: boolean;
    message: TradeChatMessage;
    error?: string;
  }>({
    method: 'POST',
    path: `/api/v1/flea/chats/${roomPk}/messages/send/`,
    body: { body },
  });
  if (!data.ok || !data.message) {
    throw new Error(data.error || 'send_failed');
  }
  return data.message;
}

export async function confirmTrade(roomPk: number): Promise<TradeChatRoom> {
  if (useMock()) {
    const data = await mockConfirmTrade(roomPk);
    return data.room;
  }
  const data = await apiRequest<{
    ok: boolean;
    room: TradeChatRoom;
    error?: string;
  }>({
    method: 'POST',
    path: `/api/v1/flea/chats/${roomPk}/confirm/`,
  });
  if (!data.ok || !data.room) {
    throw new Error(data.error || 'confirm_failed');
  }
  return data.room;
}

export async function completeHandover(
  roomPk: number
): Promise<{ room: TradeChatRoom; product_status: string }> {
  if (useMock()) {
    const data = await mockCompleteHandover(roomPk);
    return { room: data.room, product_status: data.product_status };
  }
  const data = await apiRequest<{
    ok: boolean;
    room?: TradeChatRoom;
    product_status?: string;
    error?: string;
    message?: string;
  }>({
    method: 'POST',
    path: `/api/v1/flea/chats/${roomPk}/handover-complete/`,
  });
  if (!data.ok || !data.room) {
    throw new Error(data.message || data.error || 'handover_failed');
  }
  return {
    room: data.room,
    product_status: data.product_status || data.room.product?.status || 'sold',
  };
}

/** Trade list — reuses DM inbox with `tab=trade`. */
export async function fetchTradeInbox(
  options?: { signal?: AbortSignal }
): Promise<TradeInboxResponse> {
  if (useMock()) {
    return mockFetchTradeInbox();
  }
  return apiRequest<TradeInboxResponse>({
    method: 'GET',
    path: '/api/v1/dm/inbox/?tab=trade',
    signal: options?.signal,
  });
}

export function purchaseErrorMessage(code: string): string {
  switch (code) {
    case 'sold':
      return 'この商品はすでに売却済みです。';
    case 'pending':
      return 'この商品はすでに取引中です。';
    case 'own_product':
      return '自分の商品は購入できません。';
    default:
      return '購入できません。';
  }
}

export function handoverErrorMessage(code: string): string {
  switch (code) {
    case 'not_seller':
      return '出品者のみ受け渡し完了にできます。';
    case 'already_sold':
      return 'この商品はすでに売り切れです。';
    case 'not_pending':
    case 'not_confirmed':
    case 'buyer_mismatch':
    case 'no_product':
      return '受け渡し完了にできません。取引状態を確認してください。';
    case 'save_failed':
      return '受け渡し完了の保存に失敗しました。時間をおいて再度お試しください。';
    case 'forbidden':
      return 'このチャットを操作する権限がありません。';
    case 'unauthorized':
    case 'authentication_required':
      return 'ログインが必要です。再度ログインしてからお試しください。';
    default:
      return '受け渡し完了に失敗しました。';
  }
}
