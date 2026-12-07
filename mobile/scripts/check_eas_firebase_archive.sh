#!/usr/bin/env bash
# Verify Firebase configs land in the EAS upload archive WITHOUT printing secrets.
# Mac / human step — does not start an EAS Build.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
MOBILE="$ROOT/mobile"
PROFILE="${EAS_PROFILE:-development}"
PLATFORM="${EAS_PLATFORM:-ios}"
OUT="${EAS_ARCHIVE_OUT:-$MOBILE/.tmp-eas-archive-inspect}"

cd "$MOBILE"

if [[ ! -f "$ROOT/.easignore" ]]; then
  echo "FAIL: missing repo-root .easignore" >&2
  exit 1
fi

IOS_LOCAL="config/firebase/GoogleService-Info.plist"
ANDROID_LOCAL="config/firebase/google-services.json"

echo "== local presence (paths only) =="
if [[ -f "$IOS_LOCAL" ]]; then
  BYTES=$(wc -c < "$IOS_LOCAL" | tr -d ' ')
  HASH=$(shasum -a 256 "$IOS_LOCAL" | awk '{print substr($1,1,12)}')
  echo "OK  iOS plist present  bytes=$BYTES sha256_12=$HASH"
else
  echo "WARN iOS plist missing at $IOS_LOCAL"
  echo "     Place GoogleService-Info.plist (com.wasewase.app.rn) or set EAS file env GOOGLE_SERVICES_PLIST"
fi
if [[ -f "$ANDROID_LOCAL" ]]; then
  BYTES=$(wc -c < "$ANDROID_LOCAL" | tr -d ' ')
  HASH=$(shasum -a 256 "$ANDROID_LOCAL" | awk '{print substr($1,1,12)}')
  echo "OK  Android json present bytes=$BYTES sha256_12=$HASH"
else
  echo "WARN Android json missing at $ANDROID_LOCAL (optional for this iOS-first check)"
fi

if ! command -v eas >/dev/null 2>&1; then
  echo "FAIL: eas CLI not found. Install: npm i -g eas-cli" >&2
  exit 1
fi

rm -rf "$OUT"
mkdir -p "$OUT"
echo "== eas build:inspect --stage archive (no build submit) =="
eas build:inspect \
  --platform "$PLATFORM" \
  --stage archive \
  --profile "$PROFILE" \
  --output "$OUT"

ARCHIVE_IOS=""
ARCHIVE_ANDROID=""
# EAS may nest under mobile/ depending on monorepo layout.
while IFS= read -r -d '' f; do
  case "$f" in
    *GoogleService-Info.plist) ARCHIVE_IOS="$f" ;;
    *google-services.json) ARCHIVE_ANDROID="$f" ;;
  esac
done < <(find "$OUT" \( -name 'GoogleService-Info.plist' -o -name 'google-services.json' \) -print0 2>/dev/null || true)

echo "== archive presence (no contents) =="
STATUS=0
if [[ -n "$ARCHIVE_IOS" && -f "$ARCHIVE_IOS" ]]; then
  BYTES=$(wc -c < "$ARCHIVE_IOS" | tr -d ' ')
  HASH=$(shasum -a 256 "$ARCHIVE_IOS" | awk '{print substr($1,1,12)}')
  REL="${ARCHIVE_IOS#"$OUT"/}"
  echo "OK  archive has iOS plist  rel=$REL bytes=$BYTES sha256_12=$HASH"
else
  echo "FAIL archive missing GoogleService-Info.plist" >&2
  echo "     Confirm local file exists and .easignore ends with !mobile/config/firebase/GoogleService-Info.plist" >&2
  STATUS=1
fi

if [[ -n "$ARCHIVE_ANDROID" && -f "$ARCHIVE_ANDROID" ]]; then
  BYTES=$(wc -c < "$ARCHIVE_ANDROID" | tr -d ' ')
  HASH=$(shasum -a 256 "$ARCHIVE_ANDROID" | awk '{print substr($1,1,12)}')
  REL="${ARCHIVE_ANDROID#"$OUT"/}"
  echo "OK  archive has Android json rel=$REL bytes=$BYTES sha256_12=$HASH"
else
  echo "WARN archive missing google-services.json (ok if Android file not on disk)"
fi

# Prove common secrets stayed out
for pattern in '*.p8' '*.pem' '*.p12' '*.jks'; do
  if find "$OUT" -name "$pattern" 2>/dev/null | grep -q .; then
    echo "FAIL archive unexpectedly contains $pattern" >&2
    STATUS=1
  fi
done

echo "Inspect output kept at: $OUT"
echo "Delete when done: rm -rf \"$OUT\""
exit "$STATUS"
