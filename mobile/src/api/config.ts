/**
 * API configuration for the native client.
 *
 * Development: local/test Django only (production hosts blocked).
 * Production release variant: formal production API hosts only
 * (localhost / Tailscale / demo tunnels banned).
 */

import Constants from 'expo-constants';

export type AuthMode = 'mock' | 'session_cookie_jar' | 'token';
export type ReleaseVariant = 'development' | 'production';

type Extra = {
  apiBaseUrl?: string;
  allowLiveNetwork?: boolean;
  useNativeAuthMock?: boolean;
  isDevChannel?: boolean;
  releaseVariant?: ReleaseVariant;
  bundleIdentifier?: string;
};

function envFlag(name: string, fallback: boolean): boolean {
  const raw = process.env[name];
  if (raw == null || raw === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(raw).toLowerCase());
}

const extra = (Constants.expoConfig?.extra ?? {}) as Extra;

const releaseVariant: ReleaseVariant =
  extra.releaseVariant === 'production' ? 'production' : 'development';
const isProductionRelease = releaseVariant === 'production';

const PRODUCTION_API_HOSTS = [
  'wasewase.onrender.com',
  'wasewase.com',
  'www.wasewase.com',
] as const;

const DEFAULT_PRODUCTION_API_BASE = 'https://wasewase.onrender.com';

function resolveApiBaseUrl(): string {
  if (isProductionRelease) {
    // Ignore EXPO_PUBLIC_API_BASE_URL (.env.local) for store builds.
    const fromExtra = extra.apiBaseUrl?.trim();
    if (fromExtra) return fromExtra.replace(/\/$/, '');
    return DEFAULT_PRODUCTION_API_BASE;
  }
  return (
    process.env.EXPO_PUBLIC_API_BASE_URL?.trim() ||
    extra.apiBaseUrl?.trim() ||
    'http://127.0.0.1:8000'
  );
}

const apiBaseUrl = resolveApiBaseUrl();

export const apiConfig = {
  apiBaseUrl,
  apiPrefix: '/api/v1',
  authMode: 'token' as AuthMode,
  allowLiveNetwork: isProductionRelease
    ? true
    : typeof extra.allowLiveNetwork === 'boolean'
      ? extra.allowLiveNetwork
      : envFlag('EXPO_PUBLIC_ALLOW_LIVE_NETWORK', false),
  useNativeAuthMock: isProductionRelease
    ? false
    : typeof extra.useNativeAuthMock === 'boolean'
      ? extra.useNativeAuthMock
      : envFlag('EXPO_PUBLIC_USE_NATIVE_AUTH_MOCK', true),
  isDevChannel: isProductionRelease ? false : extra.isDevChannel !== false,
  releaseVariant,
  bundleIdentifier:
    extra.bundleIdentifier ||
    (isProductionRelease ? 'com.wasewase.app' : 'com.wasewase.app.rn'),
};

function envAllowsDevTunnelApi(): boolean {
  if (isProductionRelease) return false;
  return envFlag('EXPO_PUBLIC_ALLOW_DEV_TUNNEL_API', false);
}

/** Ephemeral tunnels that only forward to a developer Mac Django (never production). */
const DEV_TUNNEL_SUFFIXES = [
  '.trycloudflare.com',
  '.ngrok-free.app',
  '.ngrok-free.dev',
  '.ngrok.io',
  '.loca.lt',
] as const;

export function assertLiveNetworkAllowed(host: string): void {
  if (!apiConfig.allowLiveNetwork) {
    throw new Error(
      'Live network is disabled. Keep allowLiveNetwork=false for production safety.'
    );
  }
  const normalized = host.toLowerCase().replace(/^\[|\]$/g, '');

  if (isProductionRelease) {
    if (!PRODUCTION_API_HOSTS.some((h) => normalized === h)) {
      throw new Error(
        `Production release refuses non-production host ${host}. Allowed: ${PRODUCTION_API_HOSTS.join(', ')}`
      );
    }
    if (
      normalized.startsWith('127.') ||
      normalized.startsWith('localhost') ||
      normalized.endsWith('.ts.net') ||
      DEV_TUNNEL_SUFFIXES.some((suffix) => normalized.endsWith(suffix))
    ) {
      throw new Error(`Production release refuses demo/dev host ${host}.`);
    }
    return;
  }

  const blocked = [...PRODUCTION_API_HOSTS];
  if (blocked.some((b) => normalized.includes(b))) {
    throw new Error('Refusing live network calls to production hosts.');
  }
  const allowedLocal =
    normalized.startsWith('127.0.0.1') ||
    normalized.startsWith('localhost') ||
    normalized.startsWith('10.') ||
    normalized.startsWith('192.168.') ||
    normalized.startsWith('172.16.') ||
    normalized.startsWith('172.17.') ||
    normalized.startsWith('172.18.') ||
    normalized.startsWith('172.19.') ||
    normalized.startsWith('172.2') ||
    normalized.startsWith('172.3') ||
    normalized.endsWith('.local');
  const allowedDevTunnel =
    envAllowsDevTunnelApi() &&
    DEV_TUNNEL_SUFFIXES.some((suffix) => normalized.endsWith(suffix));
  // Opt in to one private Tailscale HTTPS host for real-device development.
  const tailscaleHost = process.env.EXPO_PUBLIC_TAILSCALE_API_HOST?.trim().toLowerCase();
  const allowedTailscale =
    apiConfig.isDevChannel &&
    !!tailscaleHost &&
    /^[a-z0-9-]+\.[a-z0-9-]+\.ts\.net$/.test(tailscaleHost) &&
    normalized === tailscaleHost &&
    apiConfig.apiBaseUrl === `https://${tailscaleHost}`;
  if (!allowedLocal && !allowedDevTunnel && !allowedTailscale) {
    throw new Error(
      `Host ${host} is not an approved local/test target for this phase.` +
        (normalized.includes('ngrok') || normalized.includes('trycloudflare')
          ? ' Set EXPO_PUBLIC_ALLOW_DEV_TUNNEL_API=1 for ephemeral Django tunnels (university Wi-Fi).'
          : '')
    );
  }
}
