/**
 * API configuration for the native client.
 *
 * Defaults stay production-safe (mock + no live network).
 * Local/test Django only via EXPO_PUBLIC_* overrides — production hosts blocked.
 */

export type AuthMode = 'mock' | 'session_cookie_jar' | 'token';

function envFlag(name: string, fallback: boolean): boolean {
  const raw = process.env[name];
  if (raw == null || raw === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(raw).toLowerCase());
}

const apiBaseUrl =
  process.env.EXPO_PUBLIC_API_BASE_URL?.trim() || 'http://127.0.0.1:8000';

export const apiConfig = {
  apiBaseUrl,
  apiPrefix: '/api/v1',
  authMode: 'token' as AuthMode,
  /**
   * Live HTTP. Default false. Enable only with EXPO_PUBLIC_ALLOW_LIVE_NETWORK=true
   * against loopback/local test hosts.
   */
  allowLiveNetwork: envFlag('EXPO_PUBLIC_ALLOW_LIVE_NETWORK', false),
  /**
   * In-process native auth + paginated timeline mock when true.
   * Set EXPO_PUBLIC_USE_NATIVE_AUTH_MOCK=false for local Django JWT.
   */
  useNativeAuthMock: envFlag('EXPO_PUBLIC_USE_NATIVE_AUTH_MOCK', true),
};

export function assertLiveNetworkAllowed(host: string): void {
  if (!apiConfig.allowLiveNetwork) {
    throw new Error(
      'Live network is disabled. Keep allowLiveNetwork=false for production safety.'
    );
  }
  const normalized = host.toLowerCase();
  const blocked = ['wasewase.onrender.com', 'wasewase.com', 'www.wasewase.com'];
  if (blocked.some((b) => normalized.includes(b))) {
    throw new Error('Refusing live network calls to production hosts.');
  }
  const allowedLoopback =
    normalized.startsWith('127.0.0.1') ||
    normalized.startsWith('localhost') ||
    normalized.startsWith('10.') ||
    normalized.startsWith('192.168.');
  if (!allowedLoopback) {
    throw new Error(
      `Host ${host} is not an approved local/test target for this phase.`
    );
  }
}
