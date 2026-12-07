/**
 * EAS Build hook: materialize Google Services from file-type env vars.
 *
 * Runs as `eas-build-pre-install` before npm install completes / prebuild.
 * Copies EAS file env paths into mobile/config/firebase/ so app.config.ts
 * and RNFirebase plugins always see the canonical relative paths.
 *
 * Never prints file contents — only dest basename + byte size.
 */
const fs = require('fs');
const path = require('path');

const destDir = path.join(__dirname, '..', 'config', 'firebase');

const MAP = [
  {
    destName: 'GoogleService-Info.plist',
    envNames: ['GOOGLE_SERVICES_PLIST', 'GOOGLE_SERVICE_INFO_PLIST'],
  },
  {
    destName: 'google-services.json',
    envNames: ['GOOGLE_SERVICES_JSON', 'GOOGLE_SERVICES_ANDROID'],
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
    console.log(`[eas-pre-install-firebase] keep existing ${destName} (${size} bytes)`);
    return;
  }
  const hit = firstExistingEnv(envNames);
  if (!hit) {
    console.log(
      `[eas-pre-install-firebase] skip ${destName} (no local file / no ${envNames.join('|')})`
    );
    return;
  }
  fs.mkdirSync(destDir, { recursive: true });
  fs.copyFileSync(hit.src, dest);
  const size = fs.statSync(dest).size;
  console.log(
    `[eas-pre-install-firebase] wrote ${destName} from $${hit.name} (${size} bytes)`
  );
}

for (const entry of MAP) {
  materialize(entry);
}
