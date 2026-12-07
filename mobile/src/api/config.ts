/**
 * API configuration for the native client.
 *
 * Phase 1: token authMode with in-process native auth mock.
 * Live Django remains blocked (allowLiveNetwork=false) until a local/test
 * server is explicitly enabled. Production SPA/Capacitor is untouched.
 */

export type AuthMode = 'mock' | 'session_cookie_jar' | 'token';

export const apiConfig = {
  /** Django origin for future live calls. Unused while allowLiveNetwork=false. */
  apiBaseUrl: process.env.EXPO_PUBLIC_API_BASE_URL ?? 'http://127.0.0.1:8000',
  /** Keep `/api/v1` parity with the SPA. */
  apiPrefix: '/api/v1',
  /** Native JWT path (see backend /api/v1/native/auth/*). */
  authMode: 'token' as AuthMode,
  /**
   * Must stay false against production. Local/test Django may flip this
   * only when EXPO_PUBLIC_ALLOW_LIVE_NETWORK=true AND a non-production host.
   */
  allowLiveNetwork: false,
  /** Route native auth endpoints through in-process mock (no network). */
  useNativeAuthMock: true,
} as const;

export function assertLiveNetworkAllowed(host: string): void {
  if (!apiConfig.allowLiveNetwork) {
    throw new Error(
      'Live network is disabled. Keep allowLiveNetwork=false for production safety.'
    );
  }
  const blocked = ['wasewase.onrender.com', 'wasewase.com'];
  if (blocked.some((b) => host.includes(b))) {
    throw new Error('Refusing live network calls to production hosts in this phase.');
  }
}
