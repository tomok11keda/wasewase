import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useRef,
  type ReactNode,
} from 'react';

import { ApiClientError, setMemoryAccessToken } from '@/src/api/client';
import { bumpRequestFence } from '@/src/api/requestFence';
import { queryClient } from '@/src/api/queryClient';
import * as authApi from '@/src/auth/authApi';
import { beginTokenTransition, clearTokens, loadTokens, saveTokens } from '@/src/auth/tokenStore';
import { createAuthGate, commitProfileTransition } from '@/src/auth/profileTransition';
import type { AuthStatus, MePayload, ProfileAction } from '@/src/auth/types';
import {
  clearPushOwnershipState,
  ensurePushUnregister,
  syncPushOwnershipForUser,
} from '@/src/push/pushOwnership';
import { getLastRegisteredPushToken, loadPersistedRegisteredToken } from '@/src/push/pushRegistration';

type AuthContextValue = {
  status: AuthStatus;
  me: MePayload | null;
  pendingToken: string | null;
  errorMessage: string | null;
  login: (email: string, password: string) => Promise<void>;
  logout: (opts?: { revokeAll?: boolean }) => Promise<void>;
  restore: () => Promise<void>;
  clearError: () => void;
  profileBusy: boolean;
  changeProfile: (action: ProfileAction) => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const authGate = useRef(createAuthGate());
  const [profileBusy, setProfileBusy] = useState(false);
  const [status, setStatus] = useState<AuthStatus>('bootstrapping');
  const [me, setMe] = useState<MePayload | null>(null);
  const [pendingToken, setPendingToken] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const restore = useCallback(() => authGate.current.run(async () => {
    clearPushOwnershipState();
    setStatus('bootstrapping');
    setErrorMessage(null);
    try {
      const tokens = await loadTokens();
      if (!tokens) {
        setMemoryAccessToken(null);
        setMe(null);
        setStatus('unauthenticated');
        return;
      }
      setMemoryAccessToken(tokens.accessToken);
      try {
        const profile = await authApi.fetchMe();
        setMe(profile);
        setStatus('authenticated');
        if (profile.user?.id != null) void syncPushOwnershipForUser(profile.user.id);
        return;
      } catch (err) {
        if (err instanceof ApiClientError && err.status === 401) {
          // Access expired — try refresh once.
          try {
            const pair = await authApi.refreshSession(tokens.refreshToken);
            await saveTokens({
              accessToken: pair.access_token,
              refreshToken: pair.refresh_token,
            });
            setMemoryAccessToken(pair.access_token);
            setMe(pair.me);
            setStatus('authenticated');
            if (pair.me.user?.id != null) void syncPushOwnershipForUser(pair.me.user.id);
            return;
          } catch {
            await clearTokens();
            setMemoryAccessToken(null);
            setMe(null);
            setStatus('unauthenticated');
            return;
          }
        }
        if (err instanceof ApiClientError && err.code === 'network_error') {
          setStatus('offline');
          setErrorMessage(err.message);
          return;
        }
        setStatus('error');
        setErrorMessage(
          err instanceof Error ? err.message : 'セッション復元に失敗しました'
        );
      }
    } catch (err) {
      setStatus('error');
      setErrorMessage(
        err instanceof Error ? err.message : 'セッション復元に失敗しました'
      );
    }
  }), []);

  useEffect(() => {
    void restore().catch(() => {});
  }, [restore]);

  const login = useCallback((email: string, password: string) => authGate.current.run(async () => {
    setErrorMessage(null);
    setPendingToken(null);
    try {
      const pair = await authApi.loginWithPassword(email.trim(), password);
      await saveTokens({
        accessToken: pair.access_token,
        refreshToken: pair.refresh_token,
      });
      setMemoryAccessToken(pair.access_token);
      setMe(pair.me);
      setStatus('authenticated');
      if (pair.me.user?.id != null) void syncPushOwnershipForUser(pair.me.user.id);
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.code === 'email_verification_required') {
          setStatus('verification_required');
          setErrorMessage(err.message);
          const pending = err.details.pending_token;
          setPendingToken(typeof pending === 'string' ? pending : null);
          return;
        }
        if (err.code === 'network_error') {
          setStatus('offline');
          setErrorMessage(err.message);
          return;
        }
        setStatus('unauthenticated');
        setErrorMessage(err.message);
        return;
      }
      setStatus('unauthenticated');
      setErrorMessage(
        err instanceof Error ? err.message : 'ログインに失敗しました'
      );
    }
  }), []);

  const logout = useCallback((opts?: { revokeAll?: boolean }) => authGate.current.run(async () => {
    const tokens = await loadTokens();
    // Capacitor parity: DELETE /api/push-token/ *before* refresh revoke /
    // clearTokens, while Bearer access (+ refresh for one 401 retry) is valid.
    // Bound wait so hung FCM/native or tunnel never blocks local logout.
    const unregisterAbort = new AbortController();
    const unregisterTimer = setTimeout(() => unregisterAbort.abort(), 4000);
    try {
      await Promise.race([
        ensurePushUnregister({ signal: unregisterAbort.signal }),
        new Promise<never>((_, reject) => {
          unregisterAbort.signal.addEventListener(
            'abort',
            () => reject(new Error('push_unregister_timeout')),
            { once: true }
          );
        }),
      ]);
    } catch {
      // Best-effort unregister (fail/timeout); always continue logout.
    } finally {
      clearTimeout(unregisterTimer);
    }
    try {
      if (tokens) {
        await authApi.logoutSession({
          refreshToken: tokens.refreshToken,
          revokeAll: opts?.revokeAll,
        });
      }
    } catch {
      // Best-effort server revoke; always clear local.
    }
    await clearTokens();
    bumpRequestFence();
    clearPushOwnershipState();
    setMemoryAccessToken(null);
    setMe(null);
    setPendingToken(null);
    setStatus('unauthenticated');
    queryClient.clear();
  }), []);

  const changeProfile = useCallback((action: ProfileAction) => authGate.current.run(async () => {
    setProfileBusy(true);
    setErrorMessage(null);
    // Cancel in-flight work for the outgoing profile before mutating identity.
    bumpRequestFence();
    const deviceToken = getLastRegisteredPushToken();
    clearPushOwnershipState();
    let failedClosed = false;
    const signedOut = () => {
      failedClosed = true;
      bumpRequestFence();
      setMemoryAccessToken(null);
      setMe(null);
      setStatus('unauthenticated');
      queryClient.clear();
      clearPushOwnershipState();
    };
    try {
      // Resolve an expired access token before capturing the rotating refresh.
      await authApi.fetchMe();
      const previous = await loadTokens();
      if (!previous) throw new Error('再ログインしてください。');
      const pushToken = deviceToken ?? await loadPersistedRegisteredToken();
      await commitProfileTransition({
        previous, begin: beginTokenTransition,
        request: () => authApi.transitionProfile(action, previous.refreshToken, pushToken),
        save: saveTokens, clear: clearTokens, signedOut,
        publish: result => {
          // Fence again so responses started under the old Bearer cannot apply.
          bumpRequestFence();
          queryClient.clear();
          if ('access_token' in result) {
            setMemoryAccessToken(result.access_token);
            setMe(result.me);
            setStatus('authenticated');
            if (result.me.user?.id != null) void syncPushOwnershipForUser(result.me.user.id);
          } else signedOut();
        },
      });
    } catch (error) {
      if (!failedClosed && me?.user?.id != null) void syncPushOwnershipForUser(me.user.id);
      setErrorMessage(error instanceof Error ? error.message : 'プロフィールの変更に失敗しました。');
      throw error;
    } finally {
      setProfileBusy(false);
    }
  }), [me]);

  const clearError = useCallback(() => setErrorMessage(null), []);

  const value = useMemo(
    () => ({
      status,
      me,
      pendingToken,
      errorMessage,
      login,
      logout,
      restore,
      clearError,
      profileBusy,
      changeProfile,
    }),
    [
      status,
      me,
      pendingToken,
      errorMessage,
      login,
      logout,
      restore,
      clearError,
      profileBusy,
      changeProfile,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
