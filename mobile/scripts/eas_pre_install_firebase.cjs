/**
 * EAS Build hook: materialize Google Services from file-type env vars.
 *
 * Runs as `eas-build-pre-install` before npm install completes / prebuild.
 * Copies EAS file env paths into the variant-specific firebase directory so
 * app.config.ts and RNFirebase plugins see the canonical relative paths.
 *
 * Never prints file contents — only dest basename + byte size.
 */
const fs = require('fs');
const path = require('path');
const {
  resolveReleaseVariant,
} = require('../config/releaseVariant.cjs');

const firebaseRoot = path.join(__dirname, '..', 'config', 'firebase');
const variant = resolveReleaseVariant(process.env);
const destDir =
  variant === 'production' ? path.join(firebaseRoot, 'production') : firebaseRoot;

const MAP = [
  {
    destName: 'GoogleService-Info.plist',
    envNames:
      variant === 'production'
        ? [
            'GOOGLE_SERVICES_PLIST_PRODUCTION',
            'GOOGLE_SERVICES_PLIST_PROD',
            'GOOGLE_SERVICES_PLIST',
            'GOOGLE_SERVICE_INFO_PLIST',
          ]
        : ['GOOGLE_SERVICES_PLIST', 'GOOGLE_SERVICE_INFO_PLIST'],
  },
  {
    destName: 'google-services.json',
    envNames:
      variant === 'production'
        ? [
            'GOOGLE_SERVICES_JSON_PRODUCTION',
            'GOOGLE_SERVICES_JSON_PROD',
            'GOOGLE_SERVICES_JSON',
            'GOOGLE_SERVICES_ANDROID',
          ]
        : ['GOOGLE_SERVICES_JSON', 'GOOGLE_SERVICES_ANDROID'],
  },
];

function firstExistingEnv(names) {
  for (const name of names) {
    const value = process.env[name];
    if (typeof value === 'string' && value.trim() && fs.existsSync(value.trim())) {
      return { name, src: value.trim() };
    }
  }
  return null;
}

function materialize({ destName, envNames }) {
  const dest = path.join(destDir, destName);
  if (fs.existsSync(dest)) {
    const size = fs.statSync(dest).size;
    console.log(
      `[eas-pre-install-firebase] keep existing ${variant}/${destName} (${size} bytes)`
    );
    return;
  }
  const hit = firstExistingEnv(envNames);
  if (!hit) {
    console.log(
      `[eas-pre-install-firebase] skip ${variant}/${destName} (no local file / no ${envNames.join('|')})`
    );
    return;
  }
  fs.mkdirSync(destDir, { recursive: true });
  fs.copyFileSync(hit.src, dest);
  const size = fs.statSync(dest).size;
  console.log(
    `[eas-pre-install-firebase] wrote ${variant}/${destName} from $${hit.name} (${size} bytes)`
  );
}

console.log(`[eas-pre-install-firebase] variant=${variant}`);
for (const entry of MAP) {
  materialize(entry);
}
