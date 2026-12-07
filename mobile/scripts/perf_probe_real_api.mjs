#!/usr/bin/env node
/**
 * Wall-clock probe against local/test Django. Does NOT claim FPS.
 * Records timings only; never targets production hosts.
 *
 *   EXPO_PUBLIC_API_BASE_URL=http://127.0.0.1:8000 \
 *   SMOKE_EMAIL=... SMOKE_PASSWORD=... \
 *   node scripts/perf_probe_real_api.mjs
 */

const base = (process.env.EXPO_PUBLIC_API_BASE_URL || '').replace(/\/$/, '');
const email = process.env.SMOKE_EMAIL || '';
const password = process.env.SMOKE_PASSWORD || '';
const BLOCKED = ['wasewase.onrender.com', 'wasewase.com', 'www.wasewase.com'];

function assertLocal(url) {
  let host = '';
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    throw new Error(`Invalid API base: ${url}`);
  }
  if (BLOCKED.some((b) => host === b || host.endsWith(`.${b}`))) {
    throw new Error(`Refusing production host: ${host}`);
  }
  const ok =
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    host.startsWith('172.');
  if (!ok) throw new Error(`Host not in local/test allowlist: ${host}`);
}

async function req(path, { method = 'GET', token, body } = {}) {
  const headers = { Accept: 'application/json' };
  if (body != null) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const t0 = performance.now();
  const res = await fetch(`${base}${path}`, {
    method,
    headers,
    body: body != null ? JSON.stringify(body) : undefined,
  });
  const ms = Math.round(performance.now() - t0);
  let json = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }
  return { status: res.status, json, ms };
}

async function main() {
  if (!base || !email || !password) {
    console.error('Set EXPO_PUBLIC_API_BASE_URL, SMOKE_EMAIL, SMOKE_PASSWORD');
    process.exit(2);
  }
  assertLocal(base);

  const login = await req('/api/v1/native/auth/login/', {
    method: 'POST',
    body: { email, password },
  });
  console.log(`PERF login ${login.ms}ms status=${login.status}`);
  if (login.status !== 200 || !login.json?.access_token) {
    console.error('LOGIN_FAIL', login.json);
    process.exit(1);
  }
  const token = login.json.access_token;

  const probes = [
    ['timeline_page0', '/api/v1/timeline/?feed=all&sort=latest&offset=0'],
    ['timeline_page1', '/api/v1/timeline/?feed=all&sort=latest&offset=40'],
    ['dm_inbox', '/api/v1/dm/inbox/?tab=all'],
    ['notifications', '/api/v1/notifications/?mark_read=0'],
    ['courses_discover', '/api/v1/courses/discover/'],
    ['flea_list', '/api/v1/flea/'],
    ['search', '/api/v1/search/?q=a&tab=all'],
  ];
  for (const [label, path] of probes) {
    const r = await req(path, { token });
    console.log(`PERF ${label} ${r.ms}ms status=${r.status}`);
  }

  console.log('PERF_PROBE_OK (wall-clock only; UI FPS unmeasured)');
}

main().catch((err) => {
  console.error('PERF_ERROR', err.message || err);
  process.exit(1);
});
