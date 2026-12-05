/**
 * Workstream C — marketplace trades (purchase / consult / trade chat / inbox).
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

test('flea API exposes exact trade endpoints with mock gate', () => {
  assert.ok(existsSync(join(root, 'src/api/flea.ts')));
  assert.ok(existsSync(join(root, 'src/mocks/market.ts')));
  const flea = read('src/api/flea.ts');
  assert.match(flea, /useNativeAuthMock \|\| !apiConfig\.allowLiveNetwork/);
  assert.match(flea, /purchaseProduct/);
  assert.match(flea, /startChat/);
  assert.match(flea, /fetchTradeRoom/);
  assert.match(flea, /fetchTradeMessages/);
  assert.match(flea, /sendTradeMessage/);
  assert.match(flea, /confirmTrade/);
  assert.match(flea, /completeHandover/);
  assert.match(flea, /fetchTradeInbox/);
  assert.match(flea, /\/api\/v1\/flea\/products\/\$\{pk\}\/purchase\//);
  assert.match(flea, /\/api\/v1\/flea\/products\/\$\{pk\}\/chat\/start\//);
  assert.match(flea, /\/api\/v1\/flea\/chats\/\$\{roomPk\}\//);
  assert.match(flea, /\/api\/v1\/flea\/chats\/\$\{roomPk\}\/messages\//);
  assert.match(flea, /\/api\/v1\/flea\/chats\/\$\{roomPk\}\/messages\/send\//);
  assert.match(flea, /\/api\/v1\/flea\/chats\/\$\{roomPk\}\/confirm\//);
  assert.match(flea, /\/api\/v1\/flea\/chats\/\$\{roomPk\}\/handover-complete\//);
  assert.match(flea, /\/api\/v1\/dm\/inbox\/\?tab=trade/);
  assert.doesNotMatch(flea, /my-transactions|stripe|checkout|paypal/i);
});

test('market mocks cover trade lifecycle offline', () => {
  const mock = read('src/mocks/market.ts');
  assert.match(mock, /mockPurchaseProduct/);
  assert.match(mock, /mockStartProductChat/);
  assert.match(mock, /mockFetchTradeRoom/);
  assert.match(mock, /mockFetchTradeMessages/);
  assert.match(mock, /mockSendTradeMessage/);
  assert.match(mock, /mockConfirmTrade/);
  assert.match(mock, /mockCompleteHandover/);
  assert.match(mock, /mockFetchTradeInbox/);
  assert.match(mock, /can_confirm_trade/);
  assert.match(mock, /can_complete_handover/);
  assert.match(mock, /can_send_message/);
  assert.match(mock, /trade_status_label/);
  assert.doesNotMatch(mock, /https?:\/\/(?!127\.0\.0\.1)/);
});

test('query keys scoped for trade room / messages / inbox', () => {
  const keys = read('src/api/queryKeys.ts');
  assert.match(keys, /fleaTradeRoom:/);
  assert.match(keys, /fleaTradeMessages:/);
  assert.match(keys, /fleaTradeInbox:/);
});

test('flea detail wires purchase / consult and trades entry', () => {
  const detail = read('app/flea/[id].tsx');
  assert.match(detail, /purchaseProduct/);
  assert.match(detail, /startChat/);
  assert.match(detail, /購入する/);
  assert.match(detail, /相談する/);
  assert.match(detail, /\/login/);
  assert.match(detail, /\/flea\/chats\/\$\{/);
  assert.match(detail, /\/flea\/trades/);
  assert.doesNotMatch(detail, /閲覧のみ|未接続/);
});

test('trade chat room screen and seller actions', () => {
  assert.ok(existsSync(join(root, 'app/flea/chats/[roomId].tsx')));
  const chat = read('app/flea/chats/[roomId].tsx');
  assert.match(chat, /fetchTradeRoom/);
  assert.match(chat, /fetchTradeMessages/);
  assert.match(chat, /sendTradeMessage/);
  assert.match(chat, /confirmTrade/);
  assert.match(chat, /completeHandover/);
  assert.match(chat, /can_send_message/);
  assert.match(chat, /can_confirm_trade/);
  assert.match(chat, /can_complete_handover/);
  assert.match(chat, /trade_status_label/);
  assert.match(chat, /取引を開始する/);
  assert.match(chat, /受け渡し完了/);
});

test('trades list uses dm inbox tab=trade', () => {
  assert.ok(existsSync(join(root, 'app/flea/trades.tsx')));
  const trades = read('app/flea/trades.tsx');
  assert.match(trades, /fetchTradeInbox/);
  assert.match(trades, /kind === 'trade'/);
  assert.match(trades, /\/flea\/chats\/\$\{/);
  assert.doesNotMatch(trades, /my-transactions/);
});

test('stack layout registers flea trades and chat room', () => {
  const layout = read('app/_layout.tsx');
  assert.match(layout, /flea\/\[id\]/);
  assert.match(layout, /flea\/trades/);
  assert.match(layout, /flea\/chats\/\[roomId\]/);
});

test('flea tab is fifth bottom tab with trades entry', () => {
  const fleaTab = read('app/(tabs)/flea.tsx');
  assert.match(fleaTab, /fetchFleaList/);
  assert.match(fleaTab, /\/flea\/trades/);
  assert.match(fleaTab, /\/flea\/exhibit/);
  assert.match(fleaTab, /取引/);
  const tabs = read('app/(tabs)/_layout.tsx');
  assert.match(tabs, /name="flea"/);
  assert.doesNotMatch(tabs, /name="coupons"/);
});

console.log('market verify OK');
