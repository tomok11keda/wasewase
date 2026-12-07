#!/usr/bin/env node
/**
 * Isolated local/test Django smoke for RN real-API readiness.
 * Never targets production hosts. Requires live Django with JWT ON.
 *
 * Usage:
 *   EXPO_PUBLIC_API_BASE_URL=http://127.0.0.1:8000 \
 *   SMOKE_EMAIL=demo@waseda.jp SMOKE_PASSWORD=demo-pass-123 \
 *   node scripts/smoke_real_api.mjs
 *
 * Backend HTTP success ≠ iPhone UI success. Report separately.
 */

const base = (process.env.EXPO_PUBLIC_API_BASE_URL || '').replace(/\/$/, '');
const email = process.env.SMOKE_EMAIL || 'demo@waseda.jp';
const password = process.env.SMOKE_PASSWORD || 'demo-pass-123';
const partnerEmail = process.env.SMOKE_PARTNER_EMAIL || 'rn-buddy1@waseda.jp';
const partnerPassword =
  process.env.SMOKE_PARTNER_PASSWORD || process.env.SMOKE_PASSWORD || 'demo-pass-123';
const allowDevTunnel = ['1', 'true', 'yes', 'on'].includes(
  String(process.env.EXPO_PUBLIC_ALLOW_DEV_TUNNEL_API || '').toLowerCase()
);

const BLOCKED = ['wasewase.onrender.com', 'wasewase.com', 'www.wasewase.com'];
const TUNNEL_SUFFIXES = [
  '.trycloudflare.com',
  '.ngrok-free.app',
  '.ngrok-free.dev',
  '.ngrok.io',
  '.loca.lt',
];

const results = [];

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
  const local =
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host);
  const tunnel = TUNNEL_SUFFIXES.some((s) => host.endsWith(s));
  if (tunnel && !allowDevTunnel) {
    throw new Error(
      `Dev tunnel host ${host} requires EXPO_PUBLIC_ALLOW_DEV_TUNNEL_API=1`
    );
  }
  if (!local && !tunnel) {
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

function record(name, status, detail = '') {
  results.push({ name, status, detail });
  const tag = status === 'PASS' ? 'PASS' : status === 'SKIP' ? 'SKIP' : 'FAIL';
  console.log(`${tag.padEnd(4)} ${name}${detail ? ` — ${detail}` : ''}`);
}

function mustOk(label, result, okStatuses = [200]) {
  if (!okStatuses.includes(result.status)) {
    record(label, 'FAIL', `http ${result.status}`);
    console.error('  body', result.json);
    throw new Error(`${label}_FAIL`);
  }
  record(label, 'PASS', `http ${result.status}`);
  return result;
}

function expectFail(label, result, okStatuses) {
  if (!okStatuses.includes(result.status)) {
    record(label, 'FAIL', `expected ${okStatuses.join('|')} got ${result.status}`);
    throw new Error(`${label}_FAIL`);
  }
  record(label, 'PASS', `http ${result.status} (denied as expected)`);
  return result;
}

function todayParts() {
  const d = new Date();
  return {
    year: d.getFullYear(),
    month: d.getMonth() + 1,
    date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`,
  };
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
  console.log('SMOKE_ALLOW_DEV_TUNNEL', allowDevTunnel ? '1' : '0');

  // --- Auth happy path ---
  const login = mustOk(
    'AUTH_LOGIN',
    await req('/api/v1/native/auth/login/', {
      method: 'POST',
      body: { email, password },
    })
  );
  if (!login.json?.access_token || !login.json?.refresh_token) {
    throw new Error('LOGIN missing tokens');
  }
  let access = login.json.access_token;
  let refresh = login.json.refresh_token;

  expectFail(
    'AUTH_LOGIN_BAD_PASSWORD',
    await req('/api/v1/native/auth/login/', {
      method: 'POST',
      body: { email, password: 'definitely-wrong-password' },
    }),
    [400, 401]
  );

  expectFail(
    'AUTH_ME_NO_TOKEN',
    await req('/api/v1/native/auth/me/'),
    [401, 403]
  );

  const me = mustOk('AUTH_ME', await req('/api/v1/native/auth/me/', { token: access }));
  const userId = me.json?.user?.id ?? me.json?.me?.user?.id;
  if (!userId) throw new Error('ME missing user id');

  const refreshed = mustOk(
    'AUTH_REFRESH',
    await req('/api/v1/native/auth/refresh/', {
      method: 'POST',
      body: { refresh_token: refresh },
    })
  );
  access = refreshed.json.access_token;
  refresh = refreshed.json.refresh_token || refresh;

  // --- Timeline ---
  mustOk(
    'HOME_FEED',
    await req('/api/v1/timeline/?feed=all&sort=latest&offset=0', { token: access })
  );

  const form = new FormData();
  form.append('body', `[smoke] gate post ${Date.now()}`);
  const compose = mustOk(
    'HOME_COMPOSE',
    await req('/api/v1/timeline/', { method: 'POST', token: access, form }),
    [200, 201]
  );
  const postId = compose.json?.post?.id ?? compose.json?.id;
  if (!postId) throw new Error('COMPOSE missing post id');

  mustOk('HOME_POST_DETAIL', await req(`/api/v1/timeline/${postId}/`, { token: access }));
  mustOk(
    'HOME_LIKE',
    await req(`/api/v1/timeline/${postId}/like/`, { method: 'POST', token: access, body: {} }),
    [200, 201]
  );
  const replyForm = new FormData();
  replyForm.append('body', `[smoke] reply ${Date.now()}`);
  mustOk(
    'HOME_REPLY',
    await req(`/api/v1/timeline/${postId}/comments/`, {
      method: 'POST',
      token: access,
      form: replyForm,
    }),
    [200, 201]
  );

  // --- Profile / follow ---
  mustOk('PROFILE_ME', await req('/api/v1/me/profile/', { token: access }));
  mustOk('PROFILE', await req(`/api/v1/profile/${userId}/`, { token: access }));

  let partnerId = null;
  try {
    const partnerLogin = await req('/api/v1/native/auth/login/', {
      method: 'POST',
      body: { email: partnerEmail, password: partnerPassword },
    });
    if (partnerLogin.status === 200 && partnerLogin.json?.access_token) {
      const partnerMe = await req('/api/v1/native/auth/me/', {
        token: partnerLogin.json.access_token,
      });
      partnerId = partnerMe.json?.user?.id ?? partnerMe.json?.me?.user?.id ?? null;
      record('PARTNER_LOGIN', 'PASS', `id=${partnerId}`);
    } else {
      record('PARTNER_LOGIN', 'SKIP', `http ${partnerLogin.status}`);
    }
  } catch (err) {
    record('PARTNER_LOGIN', 'SKIP', String(err.message || err));
  }

  if (partnerId && partnerId !== userId) {
    mustOk(
      'FOLLOW',
      await req(`/api/v1/profile/${partnerId}/follow/`, {
        method: 'POST',
        token: access,
        body: {},
      }),
      [200, 201]
    );
  } else {
    record('FOLLOW', 'SKIP', 'no partner user');
  }

  // --- DM / notifications ---
  const inbox = mustOk(
    'DM_INBOX',
    await req('/api/v1/dm/inbox/?tab=all', { token: access })
  );
  const conversations =
    inbox.json?.conversations || inbox.json?.rooms || inbox.json?.items || [];
  // Inbox mixes dm / course / trade — only hit the 1:1 DM messages endpoint for kind=dm.
  const dmConv =
    conversations.find((c) => (c?.kind || c?.room?.kind) === 'dm') || null;
  const firstRoom = dmConv?.room_id || dmConv?.id || null;
  if (firstRoom) {
    mustOk(
      'DM_ROOM',
      await req(`/api/v1/dm/rooms/${firstRoom}/messages/`, { token: access })
    );
  } else {
    record('DM_ROOM', 'SKIP', 'no seeded dm room');
  }
  mustOk('DM_GROUPS', await req('/api/v1/dm/groups/', { token: access }));
  mustOk(
    'DM_REQUESTS',
    await req('/api/v1/dm/message-requests/', { token: access })
  );
  mustOk(
    'NOTIF_LIST',
    await req('/api/v1/notifications/?mark_read=0', { token: access })
  );
  mustOk(
    'NOTIF_UNREAD',
    await req('/api/v1/notifications/unread-count/', { token: access })
  );

  // --- Timetable ---
  mustOk('TIMETABLE_SLOTS', await req('/api/timetable/slots/', { token: access }));
  const slotKey = 'p1-d0';
  mustOk(
    'TIMETABLE_SAVE',
    await req('/api/timetable/slot/', {
      method: 'POST',
      token: access,
      body: { slot_key: slotKey, name: 'Smoke科目', room: 'S101' },
    }),
    [200, 201]
  );
  mustOk(
    'TIMETABLE_VISIBILITY',
    await req('/api/timetable/visibility/', {
      method: 'POST',
      token: access,
      body: { is_public: true },
    }),
    [200, 201]
  );

  // --- Calendar CRUD ---
  const { year, month, date } = todayParts();
  mustOk(
    'CALENDAR_MONTH',
    await req(`/api/v1/calendar/events/?year=${year}&month=${month}`, {
      token: access,
    })
  );
  const created = mustOk(
    'CALENDAR_CREATE',
    await req('/api/v1/calendar/events/create/', {
      method: 'POST',
      token: access,
      body: {
        title: `Smoke予定 ${Date.now()}`,
        date,
        start_time: '13:00',
        end_time: '14:00',
        memo: 'smoke',
        category: 'other',
      },
    }),
    [200, 201]
  );
  const eventId = created.json?.event?.id;
  if (!eventId) throw new Error('CALENDAR_CREATE missing event id');
  mustOk(
    'CALENDAR_UPDATE',
    await req(`/api/v1/calendar/events/${eventId}/`, {
      method: 'POST',
      token: access,
      body: {
        title: `Smoke予定更新 ${Date.now()}`,
        date,
        start_time: '15:00',
        end_time: '16:00',
        memo: 'updated',
        category: 'assignment',
      },
    })
  );
  mustOk(
    'CALENDAR_DELETE',
    await req(`/api/v1/calendar/events/${eventId}/delete/`, {
      method: 'POST',
      token: access,
      body: {},
    }),
    [200, 201]
  );
  expectFail(
    'CALENDAR_UPDATE_GONE',
    await req(`/api/v1/calendar/events/${eventId}/`, {
      method: 'POST',
      token: access,
      body: { title: 'nope', date },
    }),
    [404]
  );

  // --- Courses ---
  const courses = mustOk(
    'COURSES_DISCOVER',
    await req('/api/v1/courses/discover/', { token: access })
  );
  const offering =
    courses.json?.enrolled?.[0] ||
    courses.json?.active?.[0] ||
    courses.json?.popular?.[0] ||
    courses.json?.offerings?.[0] ||
    courses.json?.results?.[0] ||
    null;
  const offeringId = offering?.id || offering?.offering_id || offering?.pk || null;
  if (offeringId) {
    mustOk(
      'COURSE_DETAIL',
      await req(`/api/v1/courses/offerings/${offeringId}/`, { token: access })
    );
    mustOk(
      'COURSE_REVIEWS',
      await req(`/api/v1/courses/offerings/${offeringId}/reviews/`, {
        token: access,
      })
    );
  } else {
    record('COURSE_DETAIL', 'SKIP', 'no offering in discover');
    record('COURSE_REVIEWS', 'SKIP', 'no offering in discover');
  }
  const courseSearch = mustOk(
    'COURSES_SEARCH',
    await req(
      `/api/v1/courses/search/?q=${encodeURIComponent('ミクロ')}`,
      { token: access }
    )
  );
  const microHits = courseSearch.json?.results?.length ?? 0;
  if (microHits > 0) {
    record('COURSES_SEARCH_MICRO', 'PASS', `hits=${microHits}`);
  } else {
    record(
      'COURSES_SEARCH_MICRO',
      'FAIL',
      'expected seed ミクロ経済学入門 in disposable DB'
    );
  }
  if (offeringId) {
    const talk = await req(`/api/v1/courses/offerings/${offeringId}/talk/`, {
      method: 'POST',
      token: access,
      body: {},
    });
    if ([200, 201].includes(talk.status) && talk.json?.room?.id) {
      record('COURSE_TALK_OPEN', 'PASS', `room=${talk.json.room.id}`);
    } else {
      record(
        'COURSE_TALK_OPEN',
        'FAIL',
        `http ${talk.status} ${talk.json?.error || ''}`
      );
    }
  } else {
    record('COURSE_TALK_OPEN', 'SKIP', 'no offering');
  }

  // --- Flea ---
  const fleaList = mustOk(
    'FLEA_LIST',
    await req('/api/v1/flea/', { token: access })
  );
  const withImage = (fleaList.json?.products || []).filter((p) =>
    Boolean(p?.image_url)
  );
  if (withImage.length > 0) {
    record(
      'FLEA_IMAGE_URL',
      'PASS',
      `sample=${withImage[0].image_url} count=${withImage.length}`
    );
  } else {
    record('FLEA_IMAGE_URL', 'FAIL', 'seed products should include image_url');
  }
  const fleaForm = new FormData();
  fleaForm.append('name', `Smoke商品 ${Date.now()}`);
  fleaForm.append('price', '1000');
  fleaForm.append('handover_campus', 'waseda');
  fleaForm.append('description', 'smoke exhibit — disposable local only');
  fleaForm.append('course_name', 'Smoke授業');
  fleaForm.append('professor_name', 'Smoke教授');
  fleaForm.append('faculty', '政治経済学部');
  // ProductExhibitForm requires an image — attach a 1x1 PNG.
  const png = Uint8Array.from(
    atob(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
    ),
    (c) => c.charCodeAt(0)
  );
  fleaForm.append(
    'image',
    new Blob([png], { type: 'image/png' }),
    'smoke.png'
  );
  const exhibit = await req('/api/v1/flea/products/', {
    method: 'POST',
    token: access,
    form: fleaForm,
  });
  if ([200, 201].includes(exhibit.status)) {
    record('FLEA_EXHIBIT', 'PASS', `http ${exhibit.status}`);
    const productId = exhibit.json?.product?.id || exhibit.json?.id;
    if (productId) {
      mustOk(
        'FLEA_DETAIL',
        await req(`/api/v1/flea/products/${productId}/`, { token: access })
      );
      // Seller cannot purchase own listing — expect denial.
      const buySelf = await req(`/api/v1/flea/products/${productId}/purchase/`, {
        method: 'POST',
        token: access,
        body: {},
      });
      if ([400, 403, 409].includes(buySelf.status)) {
        record('FLEA_PURCHASE_SELF_DENIED', 'PASS', `http ${buySelf.status}`);
      } else if ([200, 201].includes(buySelf.status)) {
        record(
          'FLEA_PURCHASE_SELF_DENIED',
          'FAIL',
          'seller was allowed to purchase own item'
        );
        throw new Error('FLEA_PURCHASE_SELF_DENIED_FAIL');
      } else {
        record('FLEA_PURCHASE_SELF_DENIED', 'SKIP', `http ${buySelf.status}`);
      }
    } else {
      record('FLEA_DETAIL', 'SKIP', 'no product id');
      record('FLEA_PURCHASE_SELF_DENIED', 'SKIP', 'no product id');
    }
  } else {
    record(
      'FLEA_EXHIBIT',
      'SKIP',
      `http ${exhibit.status} (${exhibit.json?.error || exhibit.json?.message || 'required fields'})`
    );
    record('FLEA_DETAIL', 'SKIP', 'exhibit unavailable');
    record('FLEA_PURCHASE_SELF_DENIED', 'SKIP', 'exhibit unavailable');
  }
  mustOk('FLEA_TRADES_INBOX', await req('/api/v1/dm/inbox/?tab=trade', { token: access }));

  mustOk('SEARCH', await req('/api/v1/search/?q=a&tab=all', { token: access }));
  mustOk('ME_ORGS', await req('/api/v1/me/organizations/', { token: access }));

  // --- Logout / relogin ---
  mustOk(
    'AUTH_LOGOUT',
    await req('/api/v1/native/auth/logout/', {
      method: 'POST',
      body: { refresh_token: refresh },
    })
  );
  expectFail(
    'AUTH_REFRESH_AFTER_LOGOUT',
    await req('/api/v1/native/auth/refresh/', {
      method: 'POST',
      body: { refresh_token: refresh },
    }),
    [400, 401]
  );
  const relogin = mustOk(
    'AUTH_RELOGIN',
    await req('/api/v1/native/auth/login/', {
      method: 'POST',
      body: { email, password },
    })
  );
  if (!relogin.json?.access_token) throw new Error('RELOGIN missing token');

  const failed = results.filter((r) => r.status === 'FAIL');
  const skipped = results.filter((r) => r.status === 'SKIP');
  const passed = results.filter((r) => r.status === 'PASS');
  console.log('---');
  console.log(
    `REAL_API_SMOKE_SUMMARY pass=${passed.length} skip=${skipped.length} fail=${failed.length}`
  );
  if (failed.length) {
    process.exit(1);
  }
  console.log('REAL_API_SMOKE_OK');
  console.log('NOTE: Backend HTTP only — iPhone UI remains 実機待ち');
}

main().catch((err) => {
  console.error('SMOKE_ERROR', err.message || err);
  process.exit(1);
});
