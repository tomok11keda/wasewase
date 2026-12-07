const fs = require('fs');
const path = require('path');

/**
 * Detect Google Services files for app.config.ts.
 *
 * Sources (first match wins for path resolution elsewhere):
 * 1. Local files under this directory (Mac Dev Build / .easignore upload)
 * 2. EAS file-type env vars (path to uploaded secret on the build worker)
 *
 * Never logs file contents.
 */

const IOS_ENV = ['GOOGLE_SERVICES_PLIST', 'GOOGLE_SERVICE_INFO_PLIST'];
const ANDROID_ENV = ['GOOGLE_SERVICES_JSON', 'GOOGLE_SERVICES_ANDROID'];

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

const iosLocal = path.join(__dirname, 'GoogleService-Info.plist');
const androidLocal = path.join(__dirname, 'google-services.json');

module.exports = {
  ios: fs.existsSync(iosLocal) || envPathExists(IOS_ENV),
  android: fs.existsSync(androidLocal) || envPathExists(ANDROID_ENV),
  /** Absolute or relative path suitable for expo googleServicesFile, or null. */
  resolveIosPath() {
    if (fs.existsSync(iosLocal)) return './config/firebase/GoogleService-Info.plist';
    return resolveFromEnv(IOS_ENV);
  },
  resolveAndroidPath() {
    if (fs.existsSync(androidLocal)) return './config/firebase/google-services.json';
    return resolveFromEnv(ANDROID_ENV);
  },
};
