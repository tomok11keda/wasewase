const fs = require('fs');
const path = require('path');
const {
  resolveReleaseVariant,
} = require('../releaseVariant.cjs');

/**
 * Detect Google Services files for app.config.ts (variant-aware).
 *
 * Layout:
 *   mobile/config/firebase/GoogleService-Info.plist          → development (.rn) legacy
 *   mobile/config/firebase/google-services.json              → development (.rn) legacy
 *   mobile/config/firebase/production/GoogleService-Info.plist
 *   mobile/config/firebase/production/google-services.json
 *
 * Sources (first match wins):
 * 1. Variant-local files under this directory (Mac / .easignore upload)
 * 2. EAS file-type env vars (path to uploaded secret on the build worker)
 *
 * Never logs file contents.
 */

const IOS_ENV_DEV = ['GOOGLE_SERVICES_PLIST', 'GOOGLE_SERVICE_INFO_PLIST'];
const ANDROID_ENV_DEV = ['GOOGLE_SERVICES_JSON', 'GOOGLE_SERVICES_ANDROID'];
const IOS_ENV_PROD = [
  'GOOGLE_SERVICES_PLIST_PRODUCTION',
  'GOOGLE_SERVICES_PLIST_PROD',
  'GOOGLE_SERVICES_PLIST',
  'GOOGLE_SERVICE_INFO_PLIST',
];
const ANDROID_ENV_PROD = [
  'GOOGLE_SERVICES_JSON_PRODUCTION',
  'GOOGLE_SERVICES_JSON_PROD',
  'GOOGLE_SERVICES_JSON',
  'GOOGLE_SERVICES_ANDROID',
];

function envPathExists(names) {
  for (const name of names) {
    const value = process.env[name];
    if (typeof value === 'string' && value.trim() && fs.existsSync(value.trim())) {
      return true;
    }
  }
  return false;
}

function resolveFromEnv(names) {
  for (const name of names) {
    const value = process.env[name];
    if (typeof value === 'string' && value.trim() && fs.existsSync(value.trim())) {
      return value.trim();
    }
  }
  return null;
}

const rootDir = __dirname;
const iosDevLocal = path.join(rootDir, 'GoogleService-Info.plist');
const androidDevLocal = path.join(rootDir, 'google-services.json');
const iosProdLocal = path.join(rootDir, 'production', 'GoogleService-Info.plist');
const androidProdLocal = path.join(rootDir, 'production', 'google-services.json');

function pathsForVariant(variant) {
  if (variant === 'production') {
    return {
      iosLocal: iosProdLocal,
      androidLocal: androidProdLocal,
      iosRel: './config/firebase/production/GoogleService-Info.plist',
      androidRel: './config/firebase/production/google-services.json',
      iosEnv: IOS_ENV_PROD,
      androidEnv: ANDROID_ENV_PROD,
    };
  }
  return {
    iosLocal: iosDevLocal,
    androidLocal: androidDevLocal,
    iosRel: './config/firebase/GoogleService-Info.plist',
    androidRel: './config/firebase/google-services.json',
    iosEnv: IOS_ENV_DEV,
    androidEnv: ANDROID_ENV_DEV,
  };
}

function resolveFor(env = process.env) {
  const variant = resolveReleaseVariant(env);
  const paths = pathsForVariant(variant);
  const iosFromEnv = resolveFromEnv(paths.iosEnv);
  const androidFromEnv = resolveFromEnv(paths.androidEnv);
  return {
    variant,
    ios: fs.existsSync(paths.iosLocal) || envPathExists(paths.iosEnv),
    android: fs.existsSync(paths.androidLocal) || envPathExists(paths.androidEnv),
    resolveIosPath() {
      if (fs.existsSync(paths.iosLocal)) return paths.iosRel;
      return iosFromEnv;
    },
    resolveAndroidPath() {
      if (fs.existsSync(paths.androidLocal)) return paths.androidRel;
      return androidFromEnv;
    },
    absoluteIosPath() {
      if (fs.existsSync(paths.iosLocal)) return paths.iosLocal;
      return iosFromEnv;
    },
    absoluteAndroidPath() {
      if (fs.existsSync(paths.androidLocal)) return paths.androidLocal;
      return androidFromEnv;
    },
  };
}

const resolved = resolveFor(process.env);

module.exports = {
  ios: resolved.ios,
  android: resolved.android,
  variant: resolved.variant,
  resolveIosPath: () => resolveFor(process.env).resolveIosPath(),
  resolveAndroidPath: () => resolveFor(process.env).resolveAndroidPath(),
  absoluteIosPath: () => resolveFor(process.env).absoluteIosPath(),
  absoluteAndroidPath: () => resolveFor(process.env).absoluteAndroidPath(),
  resolveFor,
  pathsForVariant,
};
