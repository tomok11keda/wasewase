#!/usr/bin/env node
/**
 * Disposable local/test Django smoke for iPhone readiness.
 * Never targets production hosts. Requires live Django with JWT ON.
 *
 * Usage:
 *   EXPO_PUBLIC_API_BASE_URL=http://127.0.0.1:8000 \\
 *   SMOKE_EMAIL=demo@waseda.jp SMOKE_PASSWORD=... \\
 *   node scripts/smoke_real_api.mjs
 *
 * Backend HTTP success ≠ iPhone UI success. Report separately.
 */

const base = (process.env.EXPO_PUBLIC_API_BASE_URL || '').replace(/\/$/, '');
const email = process.env.SMOKE_EMAIL || 'demo@waseda.jp';
const password = process.env.SMOKE_PASSWORD || 'demo-pass-123';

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

async function req(path, { method = 'GET', token, body, form } = {}) {
  const headers = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (form) {
    payload = form;
  } else if (body != null) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${base}${path}`, {
    method,
    headers,
    body: payload,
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

function mustOk(label, result, okStatuses = [200]) {
  if (!okStatuses.includes(result.status)) {
    console.error(`${label}_FAIL`, result.status, result.json);
    process.exit(1);
  }
  console.log(label, result.status);
  return result;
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

  const login = mustOk(
    'LOGIN',
    await req('/api/v1/native/auth/login/', {
      method: 'POST',
      body: { email, password },
    })
  );
  if (!login.json?.access_token) {
    console.error('LOGIN_FAIL missing access_token', login.json);
    process.exit(1);
  }
  let access = login.json.access_token;
  const refresh = login.json.refresh_token;
  console.log('LOGIN_OK');

  const me = mustOk('ME', await req('/api/v1/native/auth/me/', { token: access }));
  const userId = me.json?.user?.id ?? me.json?.me?.user?.id;
  console.log('ME_USER', me.json?.user?.username || me.json?.me?.user?.username || userId);

  const feed = mustOk(
    'FEED',
    await req('/api/v1/timeline/?feed=all&sort=latest&offset=0', { token: access })
  );
  console.log('FEED_POSTS', feed.json?.posts?.length ?? 0);

  const form = new FormData();
  form.append('body', `[smoke] gate post ${Date.now()}`);
  const compose = await req('/api/v1/timeline/', {
    method: 'POST',
    token: access,
    form,
  });
  mustOk('COMPOSE', compose, [200, 201]);
  const postId = compose.json?.post?.id ?? compose.json?.id;
  console.log('COMPOSE_ID', postId);

  if (postId) {
    mustOk(
      'POST_DETAIL',
      await req(`/api/v1/timeline/${postId}/`, { token: access })
    );
    const replyForm = new FormData();
    replyForm.append('body', `[smoke] reply ${Date.now()}`);
    const reply = await req(`/api/v1/timeline/${postId}/comments/`, {
      method: 'POST',
      token: access,
      form: replyForm,
    });
    mustOk('REPLY', reply, [200, 201]);
  }

  mustOk('PROFILE_ME', await req('/api/v1/me/profile/', { token: access }));
  if (userId) {
    mustOk('PROFILE', await req(`/api/v1/profile/${userId}/`, { token: access }));
  }

  const inbox = mustOk(
    'DM_INBOX',
    await req('/api/v1/dm/inbox/?tab=all', { token: access })
  );
  const conversations =
    inbox.json?.conversations || inbox.json?.rooms || inbox.json?.items || [];
  const firstRoom =
    conversations[0]?.room_id || conversations[0]?.id || null;
  if (firstRoom) {
    mustOk(
      'DM_ROOM',
      await req(`/api/v1/dm/rooms/${firstRoom}/messages/`, { token: access })
    );
    console.log('DM_ROOM_ID', firstRoom);
  } else {
    console.log('DM_ROOM skip (no seeded room)');
  }

  mustOk('DM_GROUPS', await req('/api/v1/dm/groups/', { token: access }));
  mustOk(
    'DM_REQUESTS',
    await req('/api/v1/dm/message-requests/', { token: access })
  );

  mustOk(
    'NOTIF',
    await req('/api/v1/notifications/?mark_read=0', { token: access })
  );
  mustOk('COURSES', await req('/api/v1/courses/discover/', { token: access }));
  mustOk('TIMETABLE', await req('/api/timetable/slots/', { token: access }));
  mustOk('FLEA', await req('/api/v1/flea/', { token: access }));
  mustOk('ME_ORGS', await req('/api/v1/me/organizations/', { token: access }));
  mustOk('SEARCH', await req('/api/v1/search/?q=a&tab=all', { token: access }));

  const refreshed = mustOk(
    'REFRESH',
    await req('/api/v1/native/auth/refresh/', {
      method: 'POST',
      body: { refresh_token: refresh },
    })
  );
  if (!refreshed.json?.access_token) {
    console.error('REFRESH_FAIL missing access_token');
    process.exit(1);
  }
  access = refreshed.json.access_token;

  mustOk(
    'LOGOUT',
    await req('/api/v1/native/auth/logout/', {
      method: 'POST',
      body: { refresh_token: refresh },
    })
  );

  const relogin = mustOk(
    'RELOGIN',
    await req('/api/v1/native/auth/login/', {
      method: 'POST',
      body: { email, password },
    })
  );
  if (!relogin.json?.access_token) {
    console.error('RELOGIN_FAIL');
    process.exit(1);
  }
  console.log('RELOGIN_OK');

  console.log('REAL_API_SMOKE_OK');
  console.log('NOTE: Backend HTTP only — iPhone UI remains 実機待ち');
}

main().catch((err) => {
  console.error('SMOKE_ERROR', err.message || err);
  process.exit(1);
});
