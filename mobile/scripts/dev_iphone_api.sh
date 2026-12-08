#!/usr/bin/env bash
# One-command iPhone ↔ local Django API.
# Modes (WASE_EXPO_MODE):
#   client | dev-client  → expo start --dev-client --lan  (recommended)
#   go                   → expo start --go --lan          (legacy / quick smoke)
# Default: go (keeps npm run dev:iphone:api stable). Prefer:
#   npm run dev:iphone:client
# Never targets production. Same Wi-Fi required for real devices.
set -euo pipefail

WASE_EXPO_MODE="${WASE_EXPO_MODE:-go}"
case "$WASE_EXPO_MODE" in
  client|dev-client|dev_client) WASE_EXPO_MODE=client ;;
  go|expo-go) WASE_EXPO_MODE=go ;;
  *)
    echo "REFUSING: unknown WASE_EXPO_MODE=$WASE_EXPO_MODE (use go|client)"
    exit 2
    ;;
esac

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

DATA_DIR="$ROOT/.data"
DB_PATH="${DATABASE_PATH:-$DATA_DIR/iphone-dev.sqlite3}"
PID_DIR="$DATA_DIR/pids"
LOG_DIR="$DATA_DIR/logs"
PORT="${WASE_DJANGO_PORT:-8000}"
mkdir -p "$DATA_DIR" "$PID_DIR" "$LOG_DIR"

# --- Safety: refuse production DBs; allow only isolated iphone-dev sqlite URL ---
# Preserve existing .data/iphone-dev*.sqlite3 (FCM tokens) — never wipe.
if [[ -n "${DATABASE_URL:-}" ]]; then
  _db_url_lc="$(printf '%s' "$DATABASE_URL" | tr '[:upper:]' '[:lower:]')"
  case "$_db_url_lc" in
    postgres://*|postgresql://*|postgis://*|mysql://*|mysql2://*)
      echo "REFUSING: DATABASE_URL is not isolated sqlite (possible production)."
      echo "RECOVERY: unset DATABASE_URL; use DATABASE_PATH=\$PWD/.data/iphone-dev.sqlite3"
      exit 2
      ;;
    sqlite://*|sqlite3://*)
      _db_from_url="$(
        DATABASE_URL="$DATABASE_URL" python3 - <<'PY'
from pathlib import Path
from urllib.parse import unquote, urlparse
import os, re, sys
raw = os.environ.get("DATABASE_URL", "").strip()
p = urlparse(raw)
path = unquote(p.path or "")
if path.startswith("//"):
    path = path[1:]
resolved = Path(path).expanduser().resolve(strict=False)
if resolved.parent.name != ".data":
    print(f"parent={resolved.parent.name}", file=sys.stderr); sys.exit(1)
if not re.match(r"^iphone-dev(?:[-_.].+)?\.sqlite3$", resolved.name):
    print(f"basename={resolved.name}", file=sys.stderr); sys.exit(1)
print(resolved)
PY
      )" || {
        echo "REFUSING: sqlite DATABASE_URL must be …/.data/iphone-dev*.sqlite3"
        echo "RECOVERY: unset DATABASE_URL; export DATABASE_PATH=\$PWD/.data/iphone-dev.sqlite3"
        exit 2
      }
      DB_PATH="$_db_from_url"
      echo "OK: using isolated sqlite from DATABASE_URL (basename=$(basename "$DB_PATH"))"
      ;;
    *)
      if [[ "${WASE_ALLOW_DATABASE_URL:-}" != "1" ]]; then
        echo "REFUSING: DATABASE_URL is set. Unset it for local sqlite iPhone-dev."
        echo "RECOVERY: unset DATABASE_URL; export DATABASE_PATH=\$PWD/.data/iphone-dev.sqlite3"
        exit 2
      fi
      ;;
  esac
fi
case "${DB_PATH}" in
  *onrender*|*wasewase.com*|/var/data*)
    echo "REFUSING suspicious DATABASE_PATH=$DB_PATH"
    exit 2
    ;;
esac
unset DATABASE_URL || true
export DATABASE_PATH="$DB_PATH"
export DJANGO_DEBUG=1
export WASE_NATIVE_JWT_AUTH_ENABLED=1
export WASE_JWT_SIGNING_KEY="${WASE_JWT_SIGNING_KEY:-local-dev-jwt-signing-key-32bytes-min}"
export BROWSE_MODE_GATE_ENABLED=0
export PYTHONPATH="$ROOT"
export WASE_DEV_SEED_EMAIL="${WASE_DEV_SEED_EMAIL:-demo@waseda.jp}"
export WASE_DEV_SEED_PASSWORD="${WASE_DEV_SEED_PASSWORD:-demo-pass-123}"

# --- LAN IP (phone must reach Django; Expo tunnel alone is NOT enough) ---
LAN_IP="${DJANGO_LAN_IP:-}"
if [[ -z "$LAN_IP" ]]; then
  if command -v ipconfig >/dev/null 2>&1; then
    LAN_IP="$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || true)"
  fi
fi
if [[ -z "$LAN_IP" ]]; then
  LAN_IP="$(hostname -I 2>/dev/null | awk '{print $1}')"
fi
LAN_IP="${LAN_IP:-127.0.0.1}"

WASE_EXPO_TRANSPORT="${WASE_EXPO_TRANSPORT:-lan}"
case "$WASE_EXPO_TRANSPORT" in
  lan|tunnel) ;;
  *)
    echo "REFUSING: unknown WASE_EXPO_TRANSPORT=$WASE_EXPO_TRANSPORT (use lan|tunnel)"
    exit 2
    ;;
esac

# Optional public API base for campus Wi-Fi (ephemeral tunnel → local Django only).
# WASE_START_API_TUNNEL=1 → start cloudflared after Django, sync Expo env (Mac one-command).
API_BASE_OVERRIDE="${WASE_API_PUBLIC_BASE:-}"
START_API_TUNNEL="${WASE_START_API_TUNNEL:-0}"
if [[ "$START_API_TUNNEL" == "1" && -n "$API_BASE_OVERRIDE" ]]; then
  echo "NOTE: WASE_API_PUBLIC_BASE already set — skipping auto cloudflared start."
  START_API_TUNNEL=0
fi

refuse_prod_api_base() {
  case "$1" in
    *wasewase.onrender.com*|*://wasewase.com*|*://www.wasewase.com*)
      echo "REFUSING production API base=$1"
      exit 2
      ;;
  esac
}

if [[ -n "$API_BASE_OVERRIDE" ]]; then
  refuse_prod_api_base "$API_BASE_OVERRIDE"
  API_BASE="${API_BASE_OVERRIDE%/}"
  # Host allowlist for Django (LAN + tunnel hostname if present)
  API_HOST="$(python3 - <<PY
from urllib.parse import urlparse
print(urlparse("${API_BASE}").hostname or "")
PY
)"
  export DJANGO_ALLOWED_HOSTS="localhost,127.0.0.1,${LAN_IP},${API_HOST},testserver"
  if [[ "$API_BASE" == https://*trycloudflare.com* || "$API_BASE" == https://*ngrok* || "$API_BASE" == https://*loca.lt* ]]; then
    export EXPO_PUBLIC_ALLOW_DEV_TUNNEL_API=1
    # Accept hostname churn on Quick Tunnel restarts without DJANGO_ALLOWED_HOSTS=*
    export WASE_DEV_TUNNEL_HOSTS=1
  fi
elif [[ "$START_API_TUNNEL" == "1" ]]; then
  # Placeholder until cloudflared URL is known; Django already accepts *.trycloudflare.com
  export WASE_DEV_TUNNEL_HOSTS=1
  export EXPO_PUBLIC_ALLOW_DEV_TUNNEL_API=1
  export DJANGO_ALLOWED_HOSTS="localhost,127.0.0.1,${LAN_IP},testserver"
  API_BASE="http://${LAN_IP}:${PORT}"
else
  export DJANGO_ALLOWED_HOSTS="localhost,127.0.0.1,${LAN_IP},testserver"
  API_BASE="http://${LAN_IP}:${PORT}"
fi

echo "=========================================="
echo " WaseWase iPhone → local Django (dev only)"
echo "=========================================="
echo "ROOT=$ROOT"
echo "DATABASE_PATH=$DATABASE_PATH"
echo "LAN_IP=$LAN_IP"
echo "PORT=$PORT"
echo "API_BASE=$API_BASE"
echo "EXPO_MODE=$WASE_EXPO_MODE"
echo "EXPO_TRANSPORT=$WASE_EXPO_TRANSPORT"
echo "START_API_TUNNEL=$START_API_TUNNEL"
echo "WASE_DEV_TUNNEL_HOSTS=${WASE_DEV_TUNNEL_HOSTS:-0}"
echo "JWT=ON BROWSE_GATE=OFF"
echo "NOTE: Expo Tunnel ≠ Django reachability. Phone must reach API_BASE."

if [[ -z "$API_BASE_OVERRIDE" && ( "$LAN_IP" == "127.0.0.1" || "$LAN_IP" == "localhost" ) ]]; then
  echo "WARN: LAN_IP is loopback. An iPhone on Wi-Fi cannot reach this API."
  echo "      Run on a Mac on the same Wi-Fi, set DJANGO_LAN_IP, or use WASE_API_PUBLIC_BASE"
  echo "      with a local-only tunnel (cloudflared/ngrok) + EXPO_PUBLIC_ALLOW_DEV_TUNNEL_API=1."
  REACHABLE_HINT=0
else
  REACHABLE_HINT=1
fi

if [[ -n "${CURSOR_AGENT:-}" || -d /workspace/.worktrees || -n "${CODESPACES:-}" ]]; then
  echo "NOTE: Cloud/agent workspace detected. iPhone may not reach this host's LAN."
  echo "      Prefer running this script on your Mac for Dev Client + Django."
fi

# --- Prepare DB + accounts ---
python3 scripts/prepare_iphone_dev_db.py

# Prove seed user authenticates against THIS sqlite (no HTTP yet).
python3 - <<'PY'
import os, sys
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "wasewase.settings")
import django
django.setup()
from django.contrib.auth import authenticate
from django.conf import settings
email = os.environ["WASE_DEV_SEED_EMAIL"]
password = os.environ["WASE_DEV_SEED_PASSWORD"]
print(f"AUTH_DB={settings.DATABASES['default']['NAME']}")
user = authenticate(username=email.lower(), password=password)
if user is None or not user.is_active:
    print("AUTH_DB_FAIL: seed user did not authenticate against prepared sqlite")
    sys.exit(1)
print(f"AUTH_DB_OK username={user.username} active={user.is_active}")
PY

API_BASE_STATE_FILE="$DATA_DIR/iphone-api-base.url"
HEALTH_HELPER="$ROOT/mobile/scripts/lib/wait_public_api_health.py"

write_expo_env() {
  local base="$1"
  local tunnel_flag="${EXPO_PUBLIC_ALLOW_DEV_TUNNEL_API:-0}"
  cat > mobile/.env.local <<EOF
# Generated by mobile/scripts/dev_iphone_api.sh — do not commit
EXPO_PUBLIC_API_BASE_URL=${base}
EXPO_PUBLIC_ALLOW_LIVE_NETWORK=true
EXPO_PUBLIC_USE_NATIVE_AUTH_MOCK=false
EXPO_PUBLIC_SHOW_DEV_DIAGNOSTICS=1
EXPO_PUBLIC_CHANNEL=development
EXPO_PUBLIC_ALLOW_DEV_TUNNEL_API=${tunnel_flag}
EOF
  printf '%s\n' "$base" >"$API_BASE_STATE_FILE"
  echo "WROTE mobile/.env.local → ${base}"
}

assert_env_local_matches_api_base() {
  local base="$1"
  local got
  got="$(
    python3 - <<PY
from pathlib import Path
text = Path("mobile/.env.local").read_text(encoding="utf-8")
for line in text.splitlines():
    if line.startswith("EXPO_PUBLIC_API_BASE_URL="):
        print(line.split("=", 1)[1].strip())
        break
PY
  )"
  if [[ "$got" != "$base" ]]; then
    echo "FAIL: mobile/.env.local API base mismatch"
    echo "  expected=$base"
    echo "  got=${got:-<missing>}"
    echo "RECOVERY: npm run stop:iphone:dev && WASE_START_API_TUNNEL=1 WASE_EXPO_TUNNEL=1 npm run verify:iphone:once"
    exit 1
  fi
  echo "ENV_LOCAL_OK EXPO_PUBLIC_API_BASE_URL=$got"
}

wait_public_api_or_die() {
  local base="$1"
  local label="$2"
  echo "Waiting for public API origin + seed login via ${label}: ${base}"
  # Require seed login through the public URL (tokens never printed).
  # Dummy 401 alone is not READY — avoids masking DisallowedHost/HTML 400.
  if ! WASE_DEV_SEED_EMAIL="$WASE_DEV_SEED_EMAIL" \
    WASE_DEV_SEED_PASSWORD="$WASE_DEV_SEED_PASSWORD" \
    python3 "$HEALTH_HELPER" --base "$base" --timeout-sec 45 \
      --seed-email "$WASE_DEV_SEED_EMAIL" \
      --seed-password "$WASE_DEV_SEED_PASSWORD"; then
    echo "FAIL: ${label} did not reach Django with seed login (502/edge/auth fail ≠ success)."
    echo "RECOVERY: npm run stop:iphone:dev && unset WASE_API_PUBLIC_BASE && WASE_START_API_TUNNEL=1 WASE_EXPO_TUNNEL=1 npm run verify:iphone:once"
    exit 1
  fi
  echo "PUBLIC_API_HEALTHY ${base} (seed login OK; tokens not printed)"
}

# Write Expo env early only for LAN / pre-set public base.
# Auto-tunnel waits until Cloudflare URL is known + healthy (avoids stale LAN URL).
if [[ "$START_API_TUNNEL" != "1" ]]; then
  TUNNEL_API_FLAG="${EXPO_PUBLIC_ALLOW_DEV_TUNNEL_API:-0}"
  write_expo_env "$API_BASE"
fi

port_in_use() {
  local p="$1"
  if command -v lsof >/dev/null 2>&1; then
    lsof -nP -iTCP:"$p" -sTCP:LISTEN >/dev/null 2>&1
    return $?
  fi
  if command -v ss >/dev/null 2>&1; then
    ss -ltn "( sport = :$p )" 2>/dev/null | grep -q ":$p"
    return $?
  fi
  # Fallback: try bind via python
  python3 - "$p" <<'PY'
import socket, sys
s = socket.socket()
try:
    s.bind(("0.0.0.0", int(sys.argv[1])))
except OSError:
    sys.exit(0)  # in use
else:
    sys.exit(1)  # free
finally:
    s.close()
PY
}

stop_pidfile() {
  local name="$1"
  if [[ -f "$PID_DIR/${name}.pid" ]]; then
    old="$(cat "$PID_DIR/${name}.pid" || true)"
    if [[ -n "$old" ]] && kill -0 "$old" 2>/dev/null; then
      echo "Stopping previous tracked $name pid=$old"
      kill "$old" 2>/dev/null || true
      sleep 1
      if kill -0 "$old" 2>/dev/null; then
        kill -9 "$old" 2>/dev/null || true
      fi
    fi
    rm -f "$PID_DIR/${name}.pid"
  fi
}

stop_tracked() {
  stop_pidfile django
  stop_pidfile cloudflared
}

cleanup_on_exit() {
  echo ""
  echo "Cleaning up iPhone-dev processes..."
  stop_tracked
}
trap cleanup_on_exit EXIT INT TERM

stop_tracked

if port_in_use "$PORT"; then
  echo "PORT_IN_USE: TCP $PORT is already listening."
  echo "Refusing to probe a foreign Django/server (wrong DB / browse-gate / JWT off)."
  if command -v lsof >/dev/null 2>&1; then
    lsof -nP -iTCP:"$PORT" -sTCP:LISTEN || true
  fi
  echo "Fix: kill the process on $PORT, or run: WASE_DJANGO_PORT=8010 npm run dev:iphone:api"
  exit 1
fi

MARKER="wase-iphone-dev-$(python3 -c 'import uuid; print(uuid.uuid4().hex[:12])')"
export WASE_IPHONE_DEV_MARKER="$MARKER"

echo "Starting Django on 0.0.0.0:${PORT} (DB=$DATABASE_PATH marker=$MARKER) ..."
# Use --noreload so the listening process is the PID we track (reloader spawns a child).
nohup env \
  DATABASE_PATH="$DATABASE_PATH" \
  DJANGO_DEBUG=1 \
  WASE_NATIVE_JWT_AUTH_ENABLED=1 \
  WASE_JWT_SIGNING_KEY="$WASE_JWT_SIGNING_KEY" \
  BROWSE_MODE_GATE_ENABLED=0 \
  DJANGO_ALLOWED_HOSTS="$DJANGO_ALLOWED_HOSTS" \
  WASE_DEV_TUNNEL_HOSTS="${WASE_DEV_TUNNEL_HOSTS:-0}" \
  PYTHONPATH="$ROOT" \
  WASE_IPHONE_DEV_MARKER="$MARKER" \
  PUSH_NOTIFICATIONS_ENABLED="${PUSH_NOTIFICATIONS_ENABLED:-}" \
  FIREBASE_CREDENTIALS_PATH="${FIREBASE_CREDENTIALS_PATH:-}" \
  FIREBASE_CREDENTIALS_JSON="${FIREBASE_CREDENTIALS_JSON:-}" \
  python3 manage.py runserver 0.0.0.0:"$PORT" --noreload \
  >"$LOG_DIR/django.log" 2>&1 &
echo $! >"$PID_DIR/django.pid"
DJANGO_PID="$(cat "$PID_DIR/django.pid")"

for i in $(seq 1 60); do
  if ! kill -0 "$DJANGO_PID" 2>/dev/null; then
    echo "DJANGO_EXITED early — see $LOG_DIR/django.log"
    tail -50 "$LOG_DIR/django.log" || true
    exit 1
  fi
  if curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:${PORT}/api/v1/native/auth/login/" \
    -X POST -H 'Content-Type: application/json' \
    -d '{"email":"x","password":"y"}' 2>/dev/null | grep -Eq '400|401|403|200|404'; then
    echo "DJANGO_UP http://127.0.0.1:${PORT} pid=$DJANGO_PID"
    break
  fi
  if [[ $i -eq 60 ]]; then
    echo "DJANGO_FAILED — see $LOG_DIR/django.log"
    tail -50 "$LOG_DIR/django.log" || true
    exit 1
  fi
  sleep 0.25
done

# Confirm we are talking to OUR process (marker + DB path via dedicated diag if present).
# Login probe: never print tokens.
PROBE_JSON="$(
PORT="$PORT" python3 - <<'PY'
import json, os, urllib.request, urllib.error
email = os.environ["WASE_DEV_SEED_EMAIL"]
password = os.environ["WASE_DEV_SEED_PASSWORD"]
port = os.environ.get("PORT", "8000")
url = f"http://127.0.0.1:{port}/api/v1/native/auth/login/"
req = urllib.request.Request(
    url,
    data=json.dumps({"email": email, "password": password}).encode(),
    headers={"Content-Type": "application/json", "Accept": "application/json"},
    method="POST",
)
try:
    with urllib.request.urlopen(req, timeout=15) as res:
        body = json.loads(res.read().decode() or "{}")
        status = res.status
except urllib.error.HTTPError as e:
    raw = e.read().decode() if e.fp else ""
    try:
        body = json.loads(raw) if raw else {}
    except Exception:
        body = {"raw": raw[:200]}
    status = e.code
safe = {
    "status": status,
    "ok": bool(body.get("ok") and body.get("access_token")),
    "error": body.get("error"),
    "message": body.get("message"),
    "has_access": bool(body.get("access_token")),
    "has_pending": bool(body.get("pending_token")),
    "username": (body.get("me") or {}).get("user", {}).get("username"),
}
print(json.dumps(safe, ensure_ascii=False))
if not safe["ok"]:
    raise SystemExit(1)
# refresh / logout / relogin
access = body["access_token"]
refresh = body["refresh_token"]

def post(path, payload):
    r = urllib.request.Request(
        f"http://127.0.0.1:{port}{path}",
        data=json.dumps(payload).encode(),
        headers={"Content-Type": "application/json", "Accept": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(r, timeout=15) as res:
            return res.status, json.loads(res.read().decode() or "{}")
    except urllib.error.HTTPError as e:
        raw = e.read().decode() if e.fp else ""
        try:
            return e.code, json.loads(raw) if raw else {}
        except Exception:
            return e.code, {}

st, ref = post("/api/v1/native/auth/refresh/", {"refresh_token": refresh})
print(json.dumps({"refresh_status": st, "refresh_ok": bool(ref.get("access_token"))}))
if not ref.get("access_token"):
    raise SystemExit(1)
st, _ = post("/api/v1/native/auth/logout/", {"refresh_token": refresh})
print(json.dumps({"logout_status": st}))
st, again = post("/api/v1/native/auth/login/", {"email": email, "password": password})
print(json.dumps({"relogin_status": st, "relogin_ok": bool(again.get("access_token"))}))
if not again.get("access_token"):
    raise SystemExit(1)
print("LOGIN_FLOW_OK")
PY
)" || {
  echo "LOGIN_API_PROBE $PROBE_JSON"
  echo "LOGIN_API_FAIL — see $LOG_DIR/django.log"
  echo "Hint: foreign process on :$PORT or browse-gate blocking /api/v1/native/*"
  tail -40 "$LOG_DIR/django.log" || true
  kill "$DJANGO_PID" 2>/dev/null || true
  exit 1
}
echo "LOGIN_API_PROBE $(echo "$PROBE_JSON" | head -1)"
echo "$PROBE_JSON" | tail -n +2

# Pre-set public base must already answer through the edge (stale Quick Tunnel → 502).
if [[ -n "$API_BASE_OVERRIDE" ]]; then
  wait_public_api_or_die "$API_BASE" "WASE_API_PUBLIC_BASE"
  write_expo_env "$API_BASE"
fi

# Auto Cloudflare Quick Tunnel → local Django (never production).
if [[ "$START_API_TUNNEL" == "1" ]]; then
  if ! command -v cloudflared >/dev/null 2>&1; then
    echo "REFUSING: WASE_START_API_TUNNEL=1 but cloudflared not found on PATH"
    echo "RECOVERY: brew install cloudflared  # then re-run the same verify command"
    exit 2
  fi
  echo "Starting cloudflared Quick Tunnel → http://127.0.0.1:${PORT} ..."
  : >"$LOG_DIR/cloudflared.log"
  nohup cloudflared tunnel --url "http://127.0.0.1:${PORT}" \
    >"$LOG_DIR/cloudflared.log" 2>&1 &
  echo $! >"$PID_DIR/cloudflared.pid"
  CF_PID="$(cat "$PID_DIR/cloudflared.pid")"
  TUNNEL_URL=""
  for i in $(seq 1 60); do
    if ! kill -0 "$CF_PID" 2>/dev/null; then
      echo "cloudflared exited early — see $LOG_DIR/cloudflared.log"
      tail -40 "$LOG_DIR/cloudflared.log" || true
      echo "RECOVERY: npm run stop:iphone:dev && WASE_START_API_TUNNEL=1 WASE_EXPO_TUNNEL=1 npm run verify:iphone:once"
      exit 1
    fi
    TUNNEL_URL="$(
      LOG_DIR="$LOG_DIR" python3 - <<'PY'
import os, re
from pathlib import Path
log = Path(os.environ["LOG_DIR"]) / "cloudflared.log"
text = log.read_text(errors="ignore") if log.is_file() else ""
m = re.search(r"https://[a-z0-9-]+\.trycloudflare\.com", text)
print(m.group(0) if m else "")
PY
)"
    if [[ -n "$TUNNEL_URL" ]]; then
      break
    fi
    sleep 0.5
  done
  if [[ -z "$TUNNEL_URL" ]]; then
    echo "FAILED to parse trycloudflare URL from $LOG_DIR/cloudflared.log"
    tail -40 "$LOG_DIR/cloudflared.log" || true
    echo "RECOVERY: npm run stop:iphone:dev && WASE_START_API_TUNNEL=1 WASE_EXPO_TUNNEL=1 npm run verify:iphone:once"
    exit 1
  fi
  refuse_prod_api_base "$TUNNEL_URL"
  API_BASE="$TUNNEL_URL"
  export WASE_API_PUBLIC_BASE="$API_BASE"
  export EXPO_PUBLIC_ALLOW_DEV_TUNNEL_API=1
  export WASE_DEV_TUNNEL_HOSTS=1
  # Fail closed: URL in log ≠ origin healthy (502 must not start Expo).
  wait_public_api_or_die "$API_BASE" "cloudflared"
  write_expo_env "$API_BASE"
  echo "API_TUNNEL_READY $API_BASE (cloudflared pid=$CF_PID)"
fi

# Final readiness: only origin responses count (502/503/000 ⇒ not ready).
# Tunnel / public override already passed wait_public_api_or_die; re-assert once.
IPHONE_READY=0
origin_http_code() {
  curl -s -o /dev/null -w '%{http_code}' --max-time 5 -X POST "${1}/api/v1/native/auth/login/" \
    -H 'Content-Type: application/json' \
    -d '{"email":"x","password":"y"}' 2>/dev/null || echo 000
}
if [[ "$START_API_TUNNEL" == "1" || -n "$API_BASE_OVERRIDE" || "$REACHABLE_HINT" == "1" ]]; then
  CODE="$(origin_http_code "$API_BASE")"
  case "$CODE" in
    200|400|401|403|404|405)
      echo "API_LISTENING ${API_BASE} (http $CODE)"
      IPHONE_READY=1
      ;;
    502|503|504|520|521|522|523|524|000)
      echo "API_EDGE_OR_DOWN ${API_BASE} (http $CODE) — refusing Expo (not a success)"
      echo "RECOVERY: npm run stop:iphone:dev && unset WASE_API_PUBLIC_BASE && WASE_START_API_TUNNEL=1 WASE_EXPO_TUNNEL=1 npm run verify:iphone:once"
      exit 1
      ;;
    *)
      echo "API_UNEXPECTED ${API_BASE} (http $CODE) — refusing Expo"
      echo "RECOVERY: npm run stop:iphone:dev && WASE_START_API_TUNNEL=1 WASE_EXPO_TUNNEL=1 npm run verify:iphone:once"
      exit 1
      ;;
  esac
else
  echo "FAIL: loopback-only LAN API — iPhone cannot reach http://127.0.0.1"
  echo "RECOVERY: WASE_START_API_TUNNEL=1 WASE_EXPO_TUNNEL=1 npm run verify:iphone:once"
  exit 1
fi
echo "IPHONE_READY=${IPHONE_READY}"
assert_env_local_matches_api_base "$API_BASE"
# Expo process env must match the healthy public/LAN base (not a stale shell export).
export EXPO_PUBLIC_API_BASE_URL="$API_BASE"
echo "EXPO_ENV_OK EXPO_PUBLIC_API_BASE_URL=$EXPO_PUBLIC_API_BASE_URL"

cd mobile
if [[ ! -d node_modules ]]; then
  echo "npm ci ..."
  npm ci
fi

# Optional HTTP matrix against THIS disposable Django (never production).
if [[ "${WASE_RUN_REAL_API_SMOKE:-0}" == "1" ]]; then
  echo ""
  echo "Running real-API smoke against http://127.0.0.1:${PORT} ..."
  EXPO_PUBLIC_API_BASE_URL="http://127.0.0.1:${PORT}" \
  EXPO_PUBLIC_ALLOW_DEV_TUNNEL_API="${EXPO_PUBLIC_ALLOW_DEV_TUNNEL_API:-0}" \
  SMOKE_EMAIL="$WASE_DEV_SEED_EMAIL" \
  SMOKE_PASSWORD="$WASE_DEV_SEED_PASSWORD" \
  node scripts/smoke_real_api.mjs
fi

echo ""
echo "------------------------------------------"
echo " iPhone steps"
echo "------------------------------------------"
if [[ "$WASE_EXPO_TRANSPORT" == "tunnel" ]]; then
  echo "1. Metro uses Expo Tunnel (JS only). Confirm API_BASE is reachable from the phone."
  echo "   One-command API tunnel: WASE_START_API_TUNNEL=1 npm run verify:iphone:once"
else
  echo "1. iPhone とこの Mac を同じ Wi-Fi にする（ゲスト分離・AP isolation なし）"
  echo "   または WASE_START_API_TUNNEL=1 で Cloudflare Quick Tunnel を自動起動"
fi
if [[ "$WASE_EXPO_MODE" == "client" ]]; then
  echo "2. インストール済みの「わせわせ Dev」(Dev Client) で Metro に接続"
  echo "   （未インストール → docs/IPHONE_DEV_BUILD.md / eas build --profile development）"
else
  echo "2. Expo Go で QR を読む"
  echo "   Prefer Dev Client: npm run dev:iphone:client  (see docs/IPHONE_DEV_BUILD.md)"
fi
echo "3. ログイン: ${WASE_DEV_SEED_EMAIL} / ${WASE_DEV_SEED_PASSWORD}"
echo "4. DM確認用: rn-buddy1@waseda.jp / ${WASE_DEV_SEED_PASSWORD}"
echo "5. API base = ${API_BASE}"
echo "Django pid=$DJANGO_PID log=$LOG_DIR/django.log"
echo "Stop: npm run stop:iphone:dev   (or Ctrl-C — trap cleans PIDs)"
echo "Push probe (after device register):"
echo "  PUSH_NOTIFICATIONS_ENABLED=1 FIREBASE_CREDENTIALS_PATH=… \\"
echo "    python manage.py send_dev_push_probe --email ${WASE_DEV_SEED_EMAIL} --send"
echo "------------------------------------------"
echo ""

export EXPO_PUBLIC_API_BASE_URL="$API_BASE"
export EXPO_PUBLIC_ALLOW_LIVE_NETWORK=true
export EXPO_PUBLIC_USE_NATIVE_AUTH_MOCK=false
export EXPO_PUBLIC_SHOW_DEV_DIAGNOSTICS=1
export EXPO_PUBLIC_CHANNEL=development
export EXPO_PUBLIC_ALLOW_DEV_TUNNEL_API="${EXPO_PUBLIC_ALLOW_DEV_TUNNEL_API:-0}"

EXPO_ARGS=(start)
if [[ "$WASE_EXPO_MODE" == "client" ]]; then
  EXPO_ARGS+=(--dev-client)
else
  EXPO_ARGS+=(--go)
fi
if [[ "$WASE_EXPO_TRANSPORT" == "tunnel" ]]; then
  EXPO_ARGS+=(--tunnel)
else
  EXPO_ARGS+=(--lan)
fi
# Do not exec — keep EXIT trap so Django/cloudflared stop when Expo ends.
npx expo "${EXPO_ARGS[@]}"
