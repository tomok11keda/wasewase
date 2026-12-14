/**
 * Shared release-variant resolution for app.config.ts and pre-build checks.
 * Development stays com.wasewase.app.rn; production targets the live App Store id.
 *
 * Production is selected ONLY when EAS_BUILD_PROFILE or WASE_RELEASE_VARIANT is
 * "production". EXPO_PUBLIC_CHANNEL from .env.local alone cannot flip production
 * (prevents local env from poisoning a store config evaluation).
 */

const BUNDLE_DEV = 'com.wasewase.app.rn';
const BUNDLE_PROD = 'com.wasewase.app';

const PRODUCTION_API_HOSTS = Object.freeze([
  'wasewase.onrender.com',
  'wasewase.com',
  'www.wasewase.com',
]);

const DEFAULT_PRODUCTION_API_BASE = 'https://wasewase.onrender.com';

function normalizeFlag(value) {
  return String(value || '')
    .trim()
    .toLowerCase();
}

/**
 * @returns {'development' | 'production'}
 */
function resolveReleaseVariant(env = process.env) {
  const profile = normalizeFlag(env.EAS_BUILD_PROFILE || env.WASE_RELEASE_VARIANT);
  if (profile === 'production') return 'production';
  return 'development';
}

function isProductionVariant(env = process.env) {
  return resolveReleaseVariant(env) === 'production';
}

function bundleIdForVariant(variant) {
  return variant === 'production' ? BUNDLE_PROD : BUNDLE_DEV;
}

function appNameForVariant(variant) {
  return variant === 'production' ? 'わせわせ' : 'わせわせ Dev';
}

function schemeForVariant(variant) {
  return variant === 'production' ? 'wasewase' : 'wasewase-dev';
}

function productionApiBaseFromEnv(env = process.env) {
  const raw = (env.EXPO_PUBLIC_PRODUCTION_API_BASE_URL || '').trim();
  if (!raw) return DEFAULT_PRODUCTION_API_BASE;
  return raw.replace(/\/$/, '');
}

function assertProductionApiBase(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(`Invalid production API base URL: ${url}`);
  }
  if (parsed.protocol !== 'https:') {
    throw new Error(`Production API must be https (got ${parsed.protocol})`);
  }
  const host = parsed.hostname.toLowerCase();
  if (!PRODUCTION_API_HOSTS.includes(host)) {
    throw new Error(
      `Production API host ${host} is not allowlisted. Allowed: ${PRODUCTION_API_HOSTS.join(', ')}`
    );
  }
  if (parsed.pathname && parsed.pathname !== '/') {
    throw new Error(
      `Production API base must be origin-only (no path). Got ${parsed.pathname}`
    );
  }
  return `https://${host}`;
}

module.exports = {
  BUNDLE_DEV,
  BUNDLE_PROD,
  PRODUCTION_API_HOSTS,
  DEFAULT_PRODUCTION_API_BASE,
  resolveReleaseVariant,
  isProductionVariant,
  bundleIdForVariant,
  appNameForVariant,
  schemeForVariant,
  productionApiBaseFromEnv,
  assertProductionApiBase,
};
