// Render the real TSX with React and Expo Router's Screen. No device or network.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import React, { act } from 'react';
import jsx from 'react/jsx-runtime';
import { create } from 'react-test-renderer';
import { load } from './lib/load_ts.mjs';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function evaluate(path, deps, tsx = false) {
  const source = readFileSync(new URL('../' + path, import.meta.url), 'utf8');
  const code = tsx ? ts.transpileModule(source, {
    fileName: path, compilerOptions: {
      jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS,
    },
  }).outputText : source;
  const exports = {};
  vm.runInNewContext(code, {
    exports, requestAnimationFrame: fn => fn(),
    require(name) {
      assert.ok(name in deps, 'Unexpected module ' + name);
      return deps[name];
    },
  }, { filename: path });
  return exports;
}

const { queryKeys } = load('src/api/queryKeys.ts', {});
const native = new Proxy({ StyleSheet: { create: x => x }, Platform: { OS: 'ios' } }, {
  get: (obj, key) => obj[key] ?? key,
});

function harness(group, feedback = true) {
  let user = 1;
  let renders = 0;
  let lastRoute;
  let tree;
  const titles = [];
  const cache = new Map();
  const roomKey = group ? queryKeys.dmGroupRoom : queryKeys.dmRoom;
  const navigation = {};
  const { Screen } = evaluate('node_modules/expo-router/build/views/Screen.js', {
    react: React, '../useNavigation': { useNavigation: () => navigation },
    './useSafeLayoutEffect': { useSafeLayoutEffect: React.useLayoutEffect },
  });
  const deps = {
    react: React, 'react/jsx-runtime': jsx, 'react-native': native,
    '@shopify/flash-list': { FlashList: 'FlashList' },
    'expo-router': {
      Stack: { Screen }, useLocalSearchParams: () => ({ roomId: '42' }),
      router: { push: route => { lastRoute = route; } },
    },
    '@/constants/theme': { brand: {}, radii: {}, spacing: {}, typography: {} },
    '@/src/api/dm': {}, '@/src/api/queryKeys': { queryKeys },
    '@/src/ui/routeParams': load('src/ui/routeParams.ts', {}),
    '@/src/ui/StackScreen': { StackScreen: 'StackScreen', useStackKeyboardOffset: () => 0 },
    '@/src/auth/AuthProvider': { useAuth: () => ({ me: { user: { id: user } }, status: 'authenticated' }) },
    '@tanstack/react-query': {
      useQueryClient: () => ({}), useMutation: () => ({ mutate() {} }),
      useQuery({ queryKey }) {
        // Bound passive loops as well as synchronous layout loops.
        if (++renders > 60) throw new Error('DM render loop');
        const data = cache.get(JSON.stringify(queryKey));
        return { data, isPending: !data };
      },
    },
  };
  const Room = evaluate(group ? 'app/dm/groups/[roomId].tsx' : 'app/dm/[roomId].tsx', deps, true).default;
  const Inbox = evaluate('app/dm/index.tsx', deps, true).default;
  function Host({ page }) {
    const [, setOptions] = React.useState(null);
    navigation.setOptions = options => {
      titles.push(options.title);
      if (feedback) setOptions(options);
    };
    return React.createElement(page);
  }
  function show(page) {
    renders = 0;
    act(() => {
      const el = React.createElement(Host, { page });
      if (tree) tree.update(el);
      else tree = create(el);
    });
  }
  return {
    titles,
    room: () => show(Room),
    open() {
      cache.set(JSON.stringify(queryKeys.dmInbox(user, 'all')), { conversations: [
        { room_id: 42, display_name: 'buddy', kind: group ? 'group' : 'dm' },
      ] });
      show(Inbox);
      const list = tree.root.findByType('FlashList').props;
      list.renderItem({ item: list.data[0] }).props.onPress();
      assert.equal(lastRoute.pathname, group ? '/dm/groups/[roomId]' : '/dm/[roomId]');
      assert.equal(lastRoute.params.roomId, '42');
      show(Room);
    },
    switchTo(id) {
      user = id;
      show(Room);
    },
    loading: () => tree.root.findAllByType('ActivityIndicator').length > 0,
    fill(id) {
      user = id;
      cache.set(JSON.stringify(roomKey(42, user)), {
        room: { name: 'group' + id, partner: { display_name: 'buddy' + id }, can_send: true },
        messages: [{ id, body: 'private-' + id, created_at: '2026-01-01' }],
      });
      show(Room);
    },
    type: text => act(() => tree.root.findByType('TextInput').props.onChangeText(text)),
    send: () => act(() => tree.root.findByProps({ accessibilityLabel: '送信' }).props.onPress()),
    draft: () => tree.root.findByType('TextInput').props.value,
    messages: () => tree.root.findByType('FlatList').props.data,
    close: () => act(() => tree.unmount()),
  };
}

for (const group of [false, true]) {
  const label = group ? 'group' : 'direct';
  test(label + ' pending without navigation feedback settles', () => {
    const h = harness(group, false);
    h.room();
    h.close();
  });
  test(label + ' inbox → pending room → loaded → back → reopen stays stable', () => {
    const h = harness(group);
    h.open();
    h.fill(1);
    const writes = h.titles.length;
    assert.equal(h.titles.at(-1), group ? 'group1' : 'buddy1');
    h.type('draft');
    assert.equal(h.titles.length, writes);
    h.open();
    assert.equal(h.draft(), '');
    h.close();
  });
  test(label + ' profile change isolates server data, draft and optimistic message', () => {
    const h = harness(group);
    h.fill(1);
    h.type('pending-A');
    h.send();
    h.type('draft-A');
    assert.ok(h.messages().some(m => m._pending));
    h.switchTo(8);
    assert.ok(h.loading(), 'B must not reuse A’s cached room');
    assert.equal(h.draft(), '');
    h.fill(8);
    assert.equal(h.draft(), '');
    assert.deepEqual(Array.from(h.messages(), m => m.body), ['private-8']);
    h.switchTo(1);
    assert.equal(h.draft(), '');
    assert.deepEqual(Array.from(h.messages(), m => m.body), ['private-1']);
    h.close();
  });
}
