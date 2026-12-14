#!/usr/bin/env bash
# Verify Firebase configs land in the EAS upload archive WITHOUT printing secrets.
# Does not start an EAS Build.
#
# 1) Always runs an offline .easignore simulation (works without eas login).
# 2) If eas CLI is logged in, also runs `eas build:inspect --stage archive`.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
MOBILE="$ROOT/mobile"
PROFILE="${EAS_PROFILE:-development}"
PLATFORM="${EAS_PLATFORM:-ios}"
OUT="${EAS_ARCHIVE_OUT:-$MOBILE/.tmp-eas-archive-inspect}"

cd "$MOBILE"

if [[ ! -f "$ROOT/.easignore" ]]; then
  echo "FAIL: missing repo-root .easignore" >&2
  echo "     Expo reads .easignore from the Git repository root (monorepo: above mobile/)." >&2
  exit 1
fi
if [[ -f "$MOBILE/.easignore" ]]; then
  echo "WARN mobile/.easignore exists but EAS ignores it; only $ROOT/.easignore applies" >&2
fi
echo "OK  .easignore at git root (EAS project dir=mobile/; paths use mobile/...)"

IOS_LOCAL="config/firebase/GoogleService-Info.plist"
ANDROID_LOCAL="config/firebase/google-services.json"
IOS_PROD="config/firebase/production/GoogleService-Info.plist"
ANDROID_PROD="config/firebase/production/google-services.json"

echo "== local presence (paths only; development=.rn production=store) =="
if [[ -f "$IOS_LOCAL" ]]; then
  BYTES=$(wc -c < "$IOS_LOCAL" | tr -d ' ')
  HASH=$(shasum -a 256 "$IOS_LOCAL" | awk '{print substr($1,1,12)}')
  echo "OK  iOS plist (development) present  bytes=$BYTES sha256_12=$HASH"
else
  echo "WARN iOS plist missing at $IOS_LOCAL"
  echo "     Place GoogleService-Info.plist (com.wasewase.app.rn) or set EAS file env GOOGLE_SERVICES_PLIST"
fi
if [[ -f "$ANDROID_LOCAL" ]]; then
  BYTES=$(wc -c < "$ANDROID_LOCAL" | tr -d ' ')
  HASH=$(shasum -a 256 "$ANDROID_LOCAL" | awk '{print substr($1,1,12)}')
  echo "OK  Android json (development) present bytes=$BYTES sha256_12=$HASH"
else
  echo "WARN Android json missing at $ANDROID_LOCAL (optional for this iOS-first check)"
fi
if [[ -f "$IOS_PROD" ]]; then
  BYTES=$(wc -c < "$IOS_PROD" | tr -d ' ')
  HASH=$(shasum -a 256 "$IOS_PROD" | awk '{print substr($1,1,12)}')
  echo "OK  iOS plist (production) present  bytes=$BYTES sha256_12=$HASH"
else
  echo "WARN production iOS plist missing at $IOS_PROD (required for EAS production)"
fi
if [[ -f "$ANDROID_PROD" ]]; then
  BYTES=$(wc -c < "$ANDROID_PROD" | tr -d ' ')
  HASH=$(shasum -a 256 "$ANDROID_PROD" | awk '{print substr($1,1,12)}')
  echo "OK  Android json (production) present bytes=$BYTES sha256_12=$HASH"
fi
node "$MOBILE/scripts/verify_release_variant_prebuild.mjs" || true
if [[ "${EAS_PROFILE:-development}" == "production" ]]; then
  EAS_BUILD_PROFILE=production node "$MOBILE/scripts/verify_release_variant_prebuild.mjs"
fi

echo "== offline .easignore archive simulation =="
EAS_ARCHIVE_OUT="$OUT" node "$MOBILE/scripts/simulate_eas_archive.mjs"
STATUS=$?

run_eas_inspect=0
if command -v eas >/dev/null 2>&1; then
  EAS_BIN=(eas)
elif command -v npx >/dev/null 2>&1; then
  EAS_BIN=(npx --yes eas-cli)
else
  EAS_BIN=()
fi

if ((${#EAS_BIN[@]})); then
  if "${EAS_BIN[@]}" whoami >/dev/null 2>&1; then
    run_eas_inspect=1
  else
    echo "WARN eas CLI present but not logged in — skipping build:inspect (simulation above is the gate)"
  fi
else
  echo "WARN eas CLI not found — skipping build:inspect (simulation above is the gate)"
fi

if [[ "$run_eas_inspect" -eq 1 ]]; then
  INSPECT_OUT="${OUT}-eas-inspect"
  rm -rf "$INSPECT_OUT"
  echo "== eas build:inspect --stage archive (no build submit) =="
  "${EAS_BIN[@]}" build:inspect \
    --platform "$PLATFORM" \
    --stage archive \
    --profile "$PROFILE" \
    --output "$INSPECT_OUT" \
    --force

  ARCHIVE_IOS=""
  ARCHIVE_ANDROID=""
  while IFS= read -r -d '' f; do
    case "$f" in
      *GoogleService-Info.plist) ARCHIVE_IOS="$f" ;;
      *google-services.json) ARCHIVE_ANDROID="$f" ;;
    esac
  done < <(find "$INSPECT_OUT" \( -name 'GoogleService-Info.plist' -o -name 'google-services.json' \) -print0 2>/dev/null || true)

  echo "== eas inspect presence (no contents) =="
  if [[ -n "$ARCHIVE_IOS" && -f "$ARCHIVE_IOS" ]]; then
    BYTES=$(wc -c < "$ARCHIVE_IOS" | tr -d ' ')
    HASH=$(shasum -a 256 "$ARCHIVE_IOS" | awk '{print substr($1,1,12)}')
    REL="${ARCHIVE_IOS#"$INSPECT_OUT"/}"
    echo "OK  inspect has iOS plist  rel=$REL bytes=$BYTES sha256_12=$HASH"
  else
    echo "FAIL eas inspect missing GoogleService-Info.plist" >&2
    STATUS=1
  fi

  if [[ -n "$ARCHIVE_ANDROID" && -f "$ARCHIVE_ANDROID" ]]; then
    BYTES=$(wc -c < "$ARCHIVE_ANDROID" | tr -d ' ')
    HASH=$(shasum -a 256 "$ARCHIVE_ANDROID" | awk '{print substr($1,1,12)}')
    REL="${ARCHIVE_ANDROID#"$INSPECT_OUT"/}"
    echo "OK  inspect has Android json rel=$REL bytes=$BYTES sha256_12=$HASH"
  else
    echo "WARN eas inspect missing google-services.json (ok if Android file not on disk)"
  fi

  for pattern in '*.p8' '*.pem' '*.p12' '*.jks'; do
    if find "$INSPECT_OUT" -name "$pattern" 2>/dev/null | grep -q .; then
      echo "FAIL inspect archive unexpectedly contains $pattern" >&2
      STATUS=1
    fi
  done
fi

# Fallback presence check against simulation output when iOS file was on disk
if [[ -f "$IOS_LOCAL" && ! -f "$OUT/mobile/config/firebase/GoogleService-Info.plist" ]]; then
  echo "FAIL simulation output missing copied iOS plist" >&2
  STATUS=1
fi

echo "Inspect/simulation output: $OUT"
echo "Delete when done: rm -rf \"$OUT\""
exit "$STATUS"
