/**
 * Ensure Google Services files match the expected iOS/Android application id.
 * Never logs file contents — only paths and expected/actual bundle ids.
 */
const fs = require('fs');

function readBundleIdFromPlist(filePath) {
  const text = fs.readFileSync(filePath, 'utf8');
  // Prefer BUNDLE_ID key used by Firebase iOS plists.
  const bundleMatch = text.match(
    /<key>\s*BUNDLE_ID\s*<\/key>\s*<string>\s*([^<]+?)\s*<\/string>/i
  );
  if (bundleMatch) return bundleMatch[1].trim();
  throw new Error(`BUNDLE_ID missing in Firebase plist at ${filePath}`);
}

function readPackageFromAndroidJson(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8');
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error(`Invalid google-services.json at ${filePath}`);
  }
  const clients = Array.isArray(data?.client) ? data.client : [];
  const packages = clients
    .map((c) => c?.client_info?.android_client_info?.package_name)
    .filter((p) => typeof p === 'string' && p.trim());
  if (!packages.length) {
    throw new Error(`package_name missing in google-services.json at ${filePath}`);
  }
  return packages;
}

/**
 * @param {{ iosPath?: string | null, androidPath?: string | null, expectedBundleId: string, requirePresent?: boolean }} input
 */
function assertFirebaseMatchesBundle({
  iosPath,
  androidPath,
  expectedBundleId,
  requirePresent = false,
}) {
  const expected = String(expectedBundleId || '').trim();
  if (!expected) throw new Error('expectedBundleId is required');

  let sawAny = false;

  if (iosPath && fs.existsSync(iosPath)) {
    sawAny = true;
    const actual = readBundleIdFromPlist(iosPath);
    if (actual !== expected) {
      throw new Error(
        `Firebase iOS BUNDLE_ID mismatch: expected ${expected}, got ${actual} (${iosPath})`
      );
    }
  } else if (requirePresent) {
    throw new Error(
      `Missing Firebase iOS GoogleService-Info.plist for ${expected} (required for this variant)`
    );
  }

  if (androidPath && fs.existsSync(androidPath)) {
    sawAny = true;
    const packages = readPackageFromAndroidJson(androidPath);
    if (!packages.includes(expected)) {
      throw new Error(
        `Firebase Android package_name mismatch: expected ${expected}, got [${packages.join(', ')}] (${androidPath})`
      );
    }
  } else if (requirePresent) {
    // Android optional for iOS-first ship; only hard-fail iOS above.
    // Keep soft: production iOS App Store submit does not require Android json.
  }

  if (requirePresent && !sawAny) {
    throw new Error(`No Firebase Google Services files found for ${expected}`);
  }

  return { ok: true, expectedBundleId: expected, sawAny };
}

module.exports = {
  readBundleIdFromPlist,
  readPackageFromAndroidJson,
  assertFirebaseMatchesBundle,
};
