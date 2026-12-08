import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { ApiClientError, setMemoryAccessToken } from '@/src/api/client';
import { queryClient } from '@/src/api/queryClient';
import * as authApi from '@/src/auth/authApi';
import { clearTokens, loadTokens, saveTokens } from '@/src/auth/tokenStore';
import type { AuthStatus, MePayload } from '@/src/auth/types';
import {
  ensurePushRegistration,
  ensurePushUnregister,
} from '@/src/push/pushRegistration';

type AuthContextValue = {
  status: AuthStatus;
  me: MePayload | null;
  pendingToken: string | null;
  errorMessage: string | null;
  login: (email: string, password: string) => Promise<void>;
  logout: (opts?: { revokeAll?: boolean }) => Promise<void>;
  restore: () => Promise<void>;
  clearError: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('bootstrapping');
  const [me, setMe] = useState<MePayload | null>(null);
  const [pendingToken, setPendingToken] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const restore = useCallback(async () => {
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
        void ensurePushRegistration();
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
            void ensurePushRegistration();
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
  }, []);

  useEffect(() => {
    void restore();
  }, [restore]);

  const login = useCallback(async (email: string, password: string) => {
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
      void ensurePushRegistration();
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
  }, []);

  const logout = useCallback(async (opts?: { revokeAll?: boolean }) => {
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
    setMemoryAccessToken(null);
    setMe(null);
    setPendingToken(null);
    setStatus('unauthenticated');
    queryClient.clear();
  }, []);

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
