#!/usr/bin/env node
/**
 * Pre-build gate: fail if Bundle ID / Firebase / production API disagree.
 * Usage:
 *   node scripts/verify_release_variant_prebuild.mjs
 *   EAS_BUILD_PROFILE=production node scripts/verify_release_variant_prebuild.mjs
 *
 * Never prints Firebase file contents.
 */
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const release = require(join(root, 'config/releaseVariant.cjs'));
const present = require(join(root, 'config/firebase/present.cjs'));
const match = require(join(root, 'config/firebase/firebaseBundleMatch.cjs'));

const variant = release.resolveReleaseVariant(process.env);
const bundleId = release.bundleIdForVariant(variant);
const resolved = present.resolveFor(process.env);
const isProduction = variant === 'production';

console.log(`release_variant=${variant}`);
console.log(`bundle_id=${bundleId}`);

try {
  match.assertFirebaseMatchesBundle({
    iosPath: resolved.absoluteIosPath(),
    androidPath: resolved.absoluteAndroidPath(),
    expectedBundleId: bundleId,
    requirePresent: isProduction,
  });
  console.log(
    `firebase_match=ok ios=${Boolean(resolved.absoluteIosPath())} android=${Boolean(resolved.absoluteAndroidPath())}`
  );
} catch (err) {
  console.error(`FAIL firebase/bundle: ${err instanceof Error ? err.message : err}`);
  process.exit(1);
}

if (isProduction) {
  try {
    const api = release.assertProductionApiBase(
      release.productionApiBaseFromEnv(process.env)
    );
    console.log(`production_api=${api}`);
  } catch (err) {
    console.error(`FAIL production_api: ${err instanceof Error ? err.message : err}`);
    process.exit(1);
  }
  if (process.env.EXPO_PUBLIC_API_BASE_URL) {
    console.warn(
      'WARN EXPO_PUBLIC_API_BASE_URL is set but ignored for production (use EXPO_PUBLIC_PRODUCTION_API_BASE_URL only)'
    );
  }
} else {
  console.log('development_api_source=EXPO_PUBLIC_API_BASE_URL_or_default_localhost');
}

console.log('OK release variant prebuild gate');
