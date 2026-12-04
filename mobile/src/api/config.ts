/**
 * API configuration for the native client.
 *
 * Phase 0 (this scaffold): mock-only. No production credentials.
 * Later phases will point `apiBaseUrl` at the Django host and switch
 * `authMode` from `mock` → `session_cookie_jar` or `token` once backend
 * token auth lands.
 */

export type AuthMode = 'mock' | 'session_cookie_jar' | 'token';

export const apiConfig = {
  /** Django origin. Unused while authMode === 'mock'. */
  apiBaseUrl: 'https://wasewase.onrender.com',
  /** Keep `/api/v1` parity with the SPA. */
  apiPrefix: '/api/v1',
  authMode: 'mock' as AuthMode,
  /** Must stay false until a dedicated native auth backend path exists. */
  allowLiveNetwork: false,
} as const;

export function assertMockOnly(): void {
  if (apiConfig.allowLiveNetwork) {
    throw new Error(
      'Live network is disabled in Phase 0 scaffold. Keep allowLiveNetwork=false.'
    );
  }
}
