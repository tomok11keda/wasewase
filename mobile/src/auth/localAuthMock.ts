/**
 * In-process mock of /api/v1/native/auth/* for Phase 1 verification.
 * No network, no real credentials, no production secrets.
 */

import type { AuthErrorBody, MePayload, TokenPairResponse } from './types';

type StoredRefresh = {
  userId: number;
  familyId: string;
  revoked: boolean;
};

type MockUser = {
  id: number;
  email: string;
  password: string;
  active: boolean;
  display_name: string;
  username: string;
  /** Fixed OTP for local mock only. */
  otp?: string;
  identityId?: number;
};

const USERS: MockUser[] = [
  {
    id: 1,
    email: 'demo@waseda.jp',
    password: 'demo-pass-123',
    active: true,
    display_name: 'デモ太郎',
    username: 'demo_taro',
    identityId: 1,
  },
  {
    id: 2,
    email: 'pending@waseda.jp',
    password: 'demo-pass-123',
    active: false,
    display_name: '未認証',
    username: 'pending_user',
    otp: '123456',
    identityId: 2,
  },
  {
    id: 3,
    email: '',
    password: '',
    active: true,
    display_name: 'サブ垢',
    username: 'demo_alt',
    identityId: 1,
  },
];
let nextUserId = 10;

const refreshStore = new Map<string, StoredRefresh>();
let accessSeq = 0;
let refreshSeq = 0;
let familySeq = 0;

function meFor(userId: number): MePayload {
  const u = USERS.find((x) => x.id === userId)!;
  return {
    authenticated: true,
    user: {
      id: u.id,
      email: u.email,
      username: u.username,
      display_name: u.display_name,
      avatar_url: null,
      initial: u.display_name.slice(0, 1),
      department: '政治経済学部',
      is_operator_verified: false,
    },
    onboarding_required: false,
    onboarding_completed: true,
    pending_signup: false,
    linked_profiles: [],
    unread_notifications: 0,
    dm_unread_total: 0,
  };
}

function issuePair(userId: number, familyId?: string): TokenPairResponse {
  accessSeq += 1;
  refreshSeq += 1;
  const family = familyId ?? `fam-${++familySeq}`;
  const refresh = `refresh-${refreshSeq}`;
  refreshStore.set(refresh, { userId, familyId: family, revoked: false });
  return {
    ok: true,
    token_type: 'Bearer',
    access_token: `access-${userId}-${accessSeq}`,
    refresh_token: refresh,
    expires_in: 900,
    refresh_expires_at: new Date(Date.now() + 3600_000).toISOString(),
    me: meFor(userId),
  };
}

function parseAccess(token: string): number | null {
  const m = /^access-(\d+)-\d+$/.exec(token);
  return m ? Number(m[1]) : null;
}

export function resetLocalAuthMock(): void {
  refreshStore.clear();
  accessSeq = 0;
  refreshSeq = 0;
  familySeq = 0;
}

export type MockResult = {
  status: number;
  body:
    | TokenPairResponse
    | AuthErrorBody
    | { ok: true; me: MePayload }
    | { ok: true }
    | Record<string, unknown>;
};

export function handleLocalNativeAuth(
  method: string,
  path: string,
  body: Record<string, unknown> | undefined,
  authorization: string | undefined
): MockResult | null {
  const normalized = path.replace(/\/+$/, '') + '/';
  if (!normalized.startsWith('/api/v1/native/auth/')) {
    return null;
  }

  if (normalized === '/api/v1/native/auth/login/' && method === 'POST') {
    const email = String(body?.email ?? body?.username ?? '')
      .trim()
      .toLowerCase();
    const password = String(body?.password ?? '');
    const user = USERS.find((u) => u.email === email);
    if (!user || user.password !== password) {
      return {
        status: 400,
        body: {
          ok: false,
          error: 'invalid_credentials',
          message: 'メールアドレスまたはパスワードが正しくありません。',
        },
      };
    }
    if (!user.active) {
      return {
        status: 403,
        body: {
          ok: false,
          error: 'email_verification_required',
          message: 'メール認証が完了していません。認証コードを入力してください。',
          pending_token: `pending-${user.id}`,
        },
      };
    }
    return { status: 200, body: issuePair(user.id) };
  }

  if (normalized === '/api/v1/native/auth/refresh/' && method === 'POST') {
    const raw = String(body?.refresh_token ?? '');
    const row = refreshStore.get(raw);
    if (!row) {
      return {
        status: 401,
        body: {
          ok: false,
          error: 'invalid_refresh',
          message: 'リフレッシュトークンが無効です。',
        },
      };
    }
    if (row.revoked) {
      for (const [key, val] of refreshStore) {
        if (val.familyId === row.familyId) {
          refreshStore.set(key, { ...val, revoked: true });
        }
      }
      return {
        status: 401,
        body: {
          ok: false,
          error: 'refresh_reuse',
          message:
            'リフレッシュトークンの再利用を検知したためセッションを無効化しました。',
        },
      };
    }
    row.revoked = true;
    refreshStore.set(raw, row);
    return { status: 200, body: issuePair(row.userId, row.familyId) };
  }

  if (normalized === '/api/v1/native/auth/logout/' && method === 'POST') {
    const raw = String(body?.refresh_token ?? '');
    const revokeAll = Boolean(body?.revoke_all);
    const bearer = authorization?.replace(/^Bearer\s+/i, '').trim();
    const userId = bearer ? parseAccess(bearer) : null;
    if (revokeAll && userId != null) {
      for (const [key, val] of refreshStore) {
        if (val.userId === userId) {
          refreshStore.set(key, { ...val, revoked: true });
        }
      }
    } else if (raw && refreshStore.has(raw)) {
      const row = refreshStore.get(raw)!;
      refreshStore.set(raw, { ...row, revoked: true });
    } else if (userId != null) {
      for (const [key, val] of refreshStore) {
        if (val.userId === userId) {
          refreshStore.set(key, { ...val, revoked: true });
        }
      }
    }
    return { status: 200, body: { ok: true } };
  }

  if (normalized === '/api/v1/native/auth/me/' && method === 'GET') {
    const bearer = authorization?.replace(/^Bearer\s+/i, '').trim();
    const userId = bearer ? parseAccess(bearer) : null;
    if (userId == null) {
      return {
        status: 401,
        body: {
          ok: false,
          error: 'not_authenticated',
          message: '認証が必要です。',
        },
      };
    }
    const user = USERS.find((u) => u.id === userId && u.active);
    if (!user) {
      return {
        status: 401,
        body: {
          ok: false,
          error: 'invalid_token',
          message: 'アクセストークンが無効または期限切れです。',
        },
      };
    }
    return { status: 200, body: { ok: true, me: meFor(userId) } };
  }

  if (normalized === '/api/v1/native/auth/signup/' && method === 'POST') {
    const email = String(body?.email ?? '')
      .trim()
      .toLowerCase();
    const password1 = String(body?.password1 ?? '');
    const password2 = String(body?.password2 ?? '');
    if (!email.endsWith('@waseda.jp') || password1 !== password2 || !password1) {
      return {
        status: 400,
        body: {
          ok: false,
          error: 'validation',
          message: '入力内容を確認してください。',
        },
      };
    }
    const existing = USERS.find((u) => u.email === email);
    if (existing?.active) {
      return {
        status: 400,
        body: {
          ok: false,
          error: 'validation',
          message: 'このメールアドレスはすでに登録されています。',
        },
      };
    }
    const user =
      existing ??
      (() => {
        const created: MockUser = {
          id: nextUserId++,
          email,
          password: password1,
          active: false,
          display_name: email.split('@')[0] || 'user',
          username: `u${Date.now()}`,
          otp: '123456',
          identityId: nextUserId,
        };
        USERS.push(created);
        return created;
      })();
    user.password = password1;
    user.active = false;
    user.otp = '123456';
    return {
      status: 201,
      body: {
        ok: true,
        pending_token: `pending-${user.id}`,
        masked_email: user.email,
        message: 'モック: 認証コードは 123456 です。',
      },
    };
  }

  if (normalized === '/api/v1/native/auth/verify/' && method === 'POST') {
    const pending = String(body?.pending_token ?? '');
    const code = String(body?.code ?? '');
    const m = /^pending-(\d+)$/.exec(pending);
    if (!m) {
      return {
        status: 401,
        body: {
          ok: false,
          error: 'invalid_pending_token',
          message: '認証セッションが無効です。',
        },
      };
    }
    const user = USERS.find((u) => u.id === Number(m[1]));
    if (!user || user.active) {
      return {
        status: 400,
        body: { ok: false, error: 'no_pending', message: '新規登録からやり直してください。' },
      };
    }
    if (code !== (user.otp || '123456')) {
      return {
        status: 400,
        body: {
          ok: false,
          error: 'invalid_code',
          message: '認証コードが正しくありません。',
        },
      };
    }
    user.active = true;
    return { status: 200, body: issuePair(user.id) };
  }

  if (normalized === '/api/v1/native/auth/verify/resend/' && method === 'POST') {
    const pending = String(body?.pending_token ?? '');
    const m = /^pending-(\d+)$/.exec(pending);
    if (!m) {
      return {
        status: 401,
        body: {
          ok: false,
          error: 'invalid_pending_token',
          message: '認証セッションが無効です。',
        },
      };
    }
    const user = USERS.find((u) => u.id === Number(m[1]));
    if (!user || user.active) {
      return {
        status: 400,
        body: { ok: false, error: 'no_pending', message: '新規登録からやり直してください。' },
      };
    }
    user.otp = '123456';
    return {
      status: 200,
      body: {
        ok: true,
        pending_token: `pending-${user.id}`,
        masked_email: user.email,
        message: '認証コードを再送信しました。',
      },
    };
  }

  if (normalized === '/api/v1/native/auth/password-reset/' && method === 'POST') {
    const email = String(body?.email ?? '')
      .trim()
      .toLowerCase();
    const user = USERS.find((u) => u.email === email && u.active);
    if (!user) {
      return {
        status: 400,
        body: {
          ok: false,
          error: 'not_found',
          message: 'このメールアドレスは登録されていません。',
        },
      };
    }
    user.otp = '654321';
    return {
      status: 200,
      body: {
        ok: true,
        reset_token: `reset-${user.id}`,
        masked_email: user.email,
        message: 'モック: 確認コードは 654321 です。',
      },
    };
  }

  if (
    normalized === '/api/v1/native/auth/password-reset/verify/' &&
    method === 'POST'
  ) {
    const reset = String(body?.reset_token ?? '');
    const code = String(body?.code ?? '');
    const m = /^reset-(\d+)$/.exec(reset);
    if (!m) {
      return {
        status: 401,
        body: {
          ok: false,
          error: 'invalid_reset_token',
          message: '再設定セッションが無効です。',
        },
      };
    }
    const user = USERS.find((u) => u.id === Number(m[1]) && u.active);
    if (!user || code !== (user.otp || '654321')) {
      return {
        status: 400,
        body: {
          ok: false,
          error: 'invalid_code',
          message: '確認コードが正しくありません。',
        },
      };
    }
    return {
      status: 200,
      body: {
        ok: true,
        reset_verified_token: `reset-verified-${user.id}`,
        message: '確認コードが正しいことを確認しました。',
      },
    };
  }

  if (
    normalized === '/api/v1/native/auth/password-reset/set/' &&
    method === 'POST'
  ) {
    const token = String(body?.reset_verified_token ?? '');
    const password1 = String(body?.password1 ?? '');
    const password2 = String(body?.password2 ?? '');
    const m = /^reset-verified-(\d+)$/.exec(token);
    if (!m || password1 !== password2 || !password1) {
      return {
        status: 400,
        body: {
          ok: false,
          error: 'not_verified',
          message: '確認コードの入力からやり直してください。',
        },
      };
    }
    const user = USERS.find((u) => u.id === Number(m[1]));
    if (!user) {
      return {
        status: 400,
        body: { ok: false, error: 'not_verified', message: '再設定に失敗しました。' },
      };
    }
    user.password = password1;
    for (const [key, val] of refreshStore) {
      if (val.userId === user.id) {
        refreshStore.set(key, { ...val, revoked: true });
      }
    }
    return {
      status: 200,
      body: {
        ok: true,
        message: 'パスワードを再設定しました。新しいパスワードでログインしてください。',
      },
    };
  }

  if (normalized === '/api/v1/native/auth/switch-profile/' && method === 'POST') {
    const bearer = authorization?.replace(/^Bearer\s+/i, '').trim();
    const actorId = bearer ? parseAccess(bearer) : null;
    const actor = actorId != null ? USERS.find((u) => u.id === actorId) : null;
    const targetId = Number(body?.user_id);
    const target = USERS.find((u) => u.id === targetId && u.active);
    if (!actor || !target) {
      return {
        status: 401,
        body: { ok: false, error: 'not_authenticated', message: '認証が必要です。' },
      };
    }
    if (actor.identityId !== target.identityId) {
      return {
        status: 403,
        body: { ok: false, error: 'forbidden', message: '切り替えできません。' },
      };
    }
    const raw = String(body?.refresh_token ?? '');
    if (raw && refreshStore.has(raw)) {
      const row = refreshStore.get(raw)!;
      refreshStore.set(raw, { ...row, revoked: true });
    }
    return { status: 200, body: issuePair(target.id) };
  }

  return {
    status: 404,
    body: { ok: false, error: 'not_found', message: 'Not found' },
  };
}

/** Demo credentials for local mock only — never production. */
export const LOCAL_AUTH_DEMO = {
  email: 'demo@waseda.jp',
  password: 'demo-pass-123',
  pendingEmail: 'pending@waseda.jp',
} as const;
