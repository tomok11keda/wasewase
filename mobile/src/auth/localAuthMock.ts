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

const USERS = [
  {
    id: 1,
    email: 'demo@waseda.jp',
    password: 'demo-pass-123',
    active: true,
    display_name: 'デモ太郎',
    username: 'demo_taro',
  },
  {
    id: 2,
    email: 'pending@waseda.jp',
    password: 'demo-pass-123',
    active: false,
    display_name: '未認証',
    username: 'pending_user',
  },
] as const;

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
  body: TokenPairResponse | AuthErrorBody | { ok: true; me: MePayload } | { ok: true };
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
