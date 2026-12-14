/** Execute the real TypeScript modules with isolated native/HTTP dependencies. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

function load(relative, dependencies, globals = {}) {
  const source = readFileSync(new URL(`../${relative}`, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const module = { exports: {} };
  vm.runInNewContext(outputText, {
    module, exports: module.exports, URL, ...globals,
    require(name) {
      assert.ok(name in dependencies, `Unexpected dependency: ${name}`);
      return dependencies[name];
    },
  }, { filename: relative });
  return module.exports;
}

const host = 'dev-mac.tail-example.ts.net';
function config({ base = `https://${host}`, selected = host, live = true, dev = true } = {}) {
  return load('src/api/config.ts', {
    'expo-constants': { __esModule: true, default: { expoConfig: { extra: {
      allowLiveNetwork: live, useNativeAuthMock: false, isDevChannel: dev,
    } } } },
  }, { process: { env: {
    EXPO_PUBLIC_API_BASE_URL: base,
    EXPO_PUBLIC_TAILSCALE_API_HOST: selected,
  } } });
}

function client({ authMode = 'token', responses = [{ ok: true }] } = {}) {
  const calls = [];
  const cfg = config();
  cfg.apiConfig.authMode = authMode;
  const tokens = { accessToken: 'test-access', refreshToken: 'test-refresh' };
  const api = load('src/api/client.ts', {
    './config': cfg,
    '@/src/api/requestFence': {
      getRequestFenceGeneration: () => 0,
      getRequestFenceSignal: () => ({
        aborted: false,
        addEventListener() {},
        removeEventListener() {},
      }),
      isFenceCurrent: () => true,
      bumpRequestFence: () => 1,
    },
    '@/src/auth/localAuthMock': { handleLocalNativeAuth() { assert.fail('Mock auth invoked'); } },
    '@/src/auth/tokenStore': {
      loadTokens: async () => tokens,
      saveTokens: async value => Object.assign(tokens, value),
      clearTokens: async () => {},
    },
  }, { fetch: async (url, options) => {
    calls.push({ url, ...options });
    const body = responses[Math.min(calls.length - 1, responses.length - 1)];
    const status = body.status ?? 200;
    return { status, ok: status < 400, text: async () => JSON.stringify(body) };
  } });
  return { api, calls };
}

test('Tailscale requires exact opt-in host, HTTPS, live network and development channel', () => {
  assert.doesNotThrow(() => config().assertLiveNetworkAllowed(host));
  for (const options of [
    { selected: '' }, { selected: 'other.tail-example.ts.net' },
    { base: `http://${host}` }, { base: `https://${host}:8443` },
    { live: false }, { dev: false },
  ]) assert.throws(() => config(options).assertLiveNetworkAllowed(host));
  for (const target of ['other.tail-example.ts.net', `${host}.evil.test`, 'evil.test']) {
    assert.throws(() => config().assertLiveNetworkAllowed(target));
  }
});

test('development channel blocks production hosts even with explicit opt-in', () => {
  for (const target of ['wasewase.com', 'www.wasewase.com', 'wasewase.onrender.com']) {
    assert.throws(() => config({ base: `https://${target}`, selected: target })
      .assertLiveNetworkAllowed(target), /production/);
  }
});

test('production release variant allows only formal production hosts', () => {
  const prod = load('src/api/config.ts', {
    'expo-constants': {
      __esModule: true,
      default: {
        expoConfig: {
          extra: {
            releaseVariant: 'production',
            apiBaseUrl: 'https://wasewase.onrender.com',
            allowLiveNetwork: true,
            useNativeAuthMock: false,
            isDevChannel: false,
            bundleIdentifier: 'com.wasewase.app',
          },
        },
      },
    },
  }, { process: { env: {} } });
  assert.doesNotThrow(() => prod.assertLiveNetworkAllowed('wasewase.onrender.com'));
  assert.doesNotThrow(() => prod.assertLiveNetworkAllowed('wasewase.com'));
  assert.throws(() => prod.assertLiveNetworkAllowed('127.0.0.1'));
  assert.throws(() => prod.assertLiveNetworkAllowed(host));
});

test('push registration, unregister and re-registration omit cookies and retain Bearer', async () => {
  const { api, calls } = client();
  const push = load('src/api/pushToken.ts', {
    '@/src/api/config': config(), '@/src/api/client': api,
  });
  await push.registerPushToken('test-fcm-device', 'ios');
  await push.unregisterPushToken('test-fcm-device');
  await push.registerPushToken('test-fcm-device', 'ios');
  assert.deepEqual(calls.map(call => call.method), ['POST', 'DELETE', 'POST']);
  for (const call of calls) {
    assert.equal(call.url, `https://${host}/api/push-token/`);
    assert.equal(call.credentials, 'omit');
    assert.equal(call.headers.Authorization, 'Bearer test-access');
  }
});

test('expired JWT refresh and retry remain cookie-less', async () => {
  const { api, calls } = client({ responses: [
    { status: 401 },
    { ok: true, access_token: 'test-rotated-access', refresh_token: 'test-rotated-refresh' },
    { ok: true },
  ] });
  await api.apiRequest({ method: 'DELETE', path: '/api/push-token/', body: { token: 'test-fcm-device' } });
  assert.equal(calls.length, 3);
  assert.equal(calls[1].url, `https://${host}/api/v1/native/auth/refresh/`);
  assert.equal(calls[1].headers.Authorization, undefined);
  assert.equal(calls[2].headers.Authorization, 'Bearer test-rotated-access');
  for (const call of calls) assert.equal(call.credentials, 'omit');
});

test('native login omits cookies; session mode retains the default cookie policy', async () => {
  const native = client();
  await native.api.apiRequest({ method: 'POST', path: '/api/v1/native/auth/login/', skipAuth: true });
  assert.equal(native.calls[0].credentials, 'omit');
  assert.equal(native.calls[0].headers.Authorization, undefined);
  const session = client({ authMode: 'session_cookie_jar' });
  await session.api.apiRequest({ path: '/api/v1/me/' });
  assert.equal(session.calls[0].credentials, 'same-origin');
});
