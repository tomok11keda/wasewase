#!/usr/bin/env node
/**
 * Disposable local/test Django smoke for iPhone readiness.
 * Never targets production hosts. Requires live Django with JWT ON.
 *
 * Usage:
 *   EXPO_PUBLIC_API_BASE_URL=http://127.0.0.1:8000 \\
 *   SMOKE_EMAIL=demo@waseda.jp SMOKE_PASSWORD=... \\
 *   node scripts/smoke_real_api.mjs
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
  if (!ok) {
    throw new Error(`Host not in local/test allowlist: ${host}`);
  }
}

async function req(path, { method = 'GET', token, body } = {}) {
  const headers = { Accept: 'application/json' };
  if (body != null) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${base}${path}`, {
    method,
    headers,
    body: body != null ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text.slice(0, 200) };
  }
  return { status: res.status, json };
}

async function main() {
  if (!base || !email || !password) {
    console.error(
      'Set EXPO_PUBLIC_API_BASE_URL, SMOKE_EMAIL, SMOKE_PASSWORD (local/test only).'
    );
    process.exit(2);
  }
  assertLocal(base);
  console.log('SMOKE_BASE', base);

  const login = await req('/api/v1/native/auth/login/', {
    method: 'POST',
    body: { email, password },
  });
  if (login.status !== 200 || !login.json?.access_token) {
    console.error('LOGIN_FAIL', login.status, login.json);
    process.exit(1);
  }
  const access = login.json.access_token;
  const refresh = login.json.refresh_token;
  console.log('LOGIN_OK');

  const me = await req('/api/v1/native/auth/me/', { token: access });
  console.log('ME', me.status, me.json?.user?.username || me.json?.error);

  const feed = await req('/api/v1/timeline/?feed=all&sort=latest&offset=0', {
    token: access,
  });
  console.log('FEED', feed.status, 'posts', feed.json?.posts?.length ?? 0);

  const inbox = await req('/api/v1/dm/inbox/?tab=all', { token: access });
  console.log('DM_INBOX', inbox.status);

  const groups = await req('/api/v1/dm/groups/', { token: access });
  console.log('DM_GROUPS', groups.status);

  const reqs = await req('/api/v1/dm/message-requests/', { token: access });
  console.log('DM_REQUESTS', reqs.status);

  const notif = await req('/api/v1/notifications/?mark_read=0', {
    token: access,
  });
  console.log('NOTIF', notif.status);

  const courses = await req('/api/v1/courses/discover/', { token: access });
  console.log('COURSES', courses.status);

  const timetable = await req('/api/timetable/slots/', { token: access });
  console.log('TIMETABLE', timetable.status);

  const flea = await req('/api/v1/flea/', { token: access });
  console.log('FLEA', flea.status);

  const orgsMe = await req('/api/v1/me/organizations/', { token: access });
  console.log('ME_ORGS', orgsMe.status);

  const search = await req('/api/v1/search/?q=a&tab=all', { token: access });
  console.log('SEARCH', search.status);

  const refreshed = await req('/api/v1/native/auth/refresh/', {
    method: 'POST',
    body: { refresh_token: refresh },
  });
  console.log('REFRESH', refreshed.status, !!refreshed.json?.access_token);

  const logout = await req('/api/v1/native/auth/logout/', {
    method: 'POST',
    body: { refresh_token: refresh },
  });
  console.log('LOGOUT', logout.status);

  console.log('REAL_API_SMOKE_OK');
}

main().catch((err) => {
  console.error('SMOKE_ERROR', err.message || err);
  process.exit(1);
});
