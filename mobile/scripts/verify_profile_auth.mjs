import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from './lib/load_ts.mjs';
class ApiClientError extends Error { constructor(status) { super('test rejection'); this.status = status; } }
const transition = load('src/auth/profileTransition.ts', { '@/src/api/client': { ApiClientError } });
const previous = { accessToken: 'old-access', refreshToken: 'old-refresh' };
const next = { ok: true, access_token: 'new-access', refresh_token: 'new-refresh', me: { authenticated: true, user: { id: 2 } } };
function storage() {
  const map = new Map([['access', previous.accessToken], ['refresh', previous.refreshToken]]);
  let fail = false;
  const deps = { SecureKeys: { session: 'session', accessToken: 'access', refreshToken: 'refresh' },
    secureGet: async key => map.get(key) ?? null,
    secureSet: async (key, value) => { if (fail) throw Error('storage unavailable'); map.set(key, value); },
    secureDelete: async key => map.delete(key),
  };
  const restart = () => load('src/auth/tokenStore.ts', { '@/src/api/secureStorage': deps });
  return { map, restart, fail: value => { fail = value; }, store: restart() };
}

test('single-record tokens migrate legacy keys and cannot resurrect after logout', async () => {
  const s = storage();
  assert.equal((await s.store.loadTokens()).accessToken, 'old-access');
  assert.equal(s.map.has('access'), false);
  await s.store.clearTokens();
  s.map.set('access', 'stale'); s.map.set('refresh', 'stale');
  assert.equal(await s.restart().loadTokens(), null);
});

test('interrupted transition on restart fails closed; torn token pair is impossible', async () => {
  const s = storage();
  await s.store.loadTokens();
  await s.store.beginTokenTransition();
  s.fail(true);
  await assert.rejects(s.store.saveTokens({ accessToken: 'new', refreshToken: 'new' }));
  s.fail(false);
  assert.equal(await s.restart().loadTokens(), null);
});

test('double tap and overlapping logout are rejected by the same gate', async () => {
  const gate = transition.createAuthGate();
  let release; let count = 0;
  const first = gate.run(() => new Promise(resolve => { count++; release = resolve; }));
  await assert.rejects(gate.run(async () => { count++; }));
  assert.equal(count, 1); release(); await first;
  await gate.run(async () => { count++; }); assert.equal(count, 2);
});

function harness(s, request) {
  const events = [];
  return { events, deps: { previous, begin: s.store.beginTokenTransition, request,
    save: s.store.saveTokens, clear: s.store.clearTokens,
    signedOut: () => events.push('signed-out'), publish: () => events.push('published') } };
}

test('publish follows durable commit; rejected mutation restores old credentials', async () => {
  const s = storage();
  const h = harness(s, async () => next);
  h.deps.publish = () => { assert.match(s.map.get('session'), /new-access/); h.events.push('published'); };
  await transition.commitProfileTransition(h.deps);
  assert.deepEqual(h.events, ['published']);
  const rejected = harness(s, async () => { throw new ApiClientError(403); });
  await assert.rejects(transition.commitProfileTransition(rejected.deps));
  assert.equal((await s.store.loadTokens()).accessToken, 'old-access');
  assert.deepEqual(rejected.events, []);
});

test('lost server response and failed local commit require fresh login, never old me', async () => {
  for (const mode of ['network', 'storage', 'unauthorized']) {
    const s = storage();
    const h = harness(s, async () => {
      if (mode === 'network') throw Error('network lost after commit');
      if (mode === 'unauthorized') throw new ApiClientError(401);
      s.fail(true); return next;
    });
    await assert.rejects(transition.commitProfileTransition(h.deps));
    assert.deepEqual(h.events, ['signed-out']);
    s.fail(false); assert.equal(await s.restart().loadTokens(), null);
  }
});
