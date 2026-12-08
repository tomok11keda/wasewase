#!/usr/bin/env python3
"""Poll a public (tunnel) Django API until origin + seed login succeed.

Fail closed on Cloudflare/edge codes (502/503/52x) and timeouts.

Phases:
1) Origin liveness with intentional bad credentials — accepts only JSON
   auth-style errors (400/401 with {"error": ...}). HTML/DisallowedHost
   400 is NOT success.
2) Optional seed login (--seed-email/--seed-password or env) — requires
   HTTP 200 with ok + access_token. Tokens are never printed.

Never prints tokens or passwords.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.request
from urllib.parse import urlparse

EDGE_CODES = {0, 502, 503, 504, 520, 521, 522, 523, 524}


def _normalize_base(raw: str) -> str:
    base = (raw or "").strip().rstrip("/")
    if not base:
        raise SystemExit("REFUSING: empty API base")
    parsed = urlparse(base)
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        raise SystemExit(f"REFUSING: invalid API base {base!r}")
    host = parsed.hostname.lower()
    blocked = ("wasewase.onrender.com", "wasewase.com", "www.wasewase.com")
    if any(b in host for b in blocked):
        raise SystemExit(f"REFUSING production API base={base}")
    return base


def _post_login(base: str, email: str, password: str, timeout: float):
    url = f"{base}/api/v1/native/auth/login/"
    payload = json.dumps({"email": email, "password": password}).encode()
    req = urllib.request.Request(
        url,
        data=payload,
        headers={
            "Content-Type": "application/json",
            "Accept": "application/json",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as res:
            raw = res.read().decode("utf-8", errors="replace")
            try:
                body = json.loads(raw) if raw else {}
            except json.JSONDecodeError:
                body = {"_non_json": True}
            return int(res.status), body, dict(res.headers.items())
    except urllib.error.HTTPError as exc:
        raw = exc.read().decode("utf-8", errors="replace") if exc.fp else ""
        try:
            body = json.loads(raw) if raw else {}
        except json.JSONDecodeError:
            body = {"_non_json": True, "_raw_prefix": raw[:80]}
        return int(exc.code), body, {}
    except Exception:
        return 0, {}, {}


def _is_json_auth_error(status: int, body: dict) -> bool:
    """Intentional bad-cred probe success: Django JSON error, not edge/HTML."""
    if status not in (400, 401):
        return False
    if not isinstance(body, dict) or body.get("_non_json"):
        return False
    # Native login failures expose error/message keys; DisallowedHost is HTML.
    return bool(body.get("error") or body.get("message") or body.get("ok") is False)


def _seed_login_ok(status: int, body: dict) -> bool:
    if status != 200:
        return False
    if not isinstance(body, dict) or body.get("_non_json"):
        return False
    return bool(body.get("ok") and body.get("access_token"))


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", required=True, help="API base URL")
    parser.add_argument("--timeout-sec", type=float, default=45.0)
    parser.add_argument("--interval-sec", type=float, default=1.0)
    parser.add_argument("--request-timeout-sec", type=float, default=5.0)
    parser.add_argument(
        "--seed-email",
        default=os.environ.get("WASE_DEV_SEED_EMAIL", ""),
        help="Seed email for real login through the public URL",
    )
    parser.add_argument(
        "--seed-password",
        default=os.environ.get("WASE_DEV_SEED_PASSWORD", ""),
        help="Seed password (never logged)",
    )
    parser.add_argument(
        "--require-seed-login",
        action="store_true",
        default=True,
        help="Require successful seed login (default on)",
    )
    parser.add_argument(
        "--no-require-seed-login",
        action="store_false",
        dest="require_seed_login",
        help="Only check origin JSON auth-error liveness",
    )
    args = parser.parse_args()

    base = _normalize_base(args.base)
    require_seed = bool(args.require_seed_login)
    seed_email = (args.seed_email or "").strip()
    seed_password = args.seed_password or ""
    if require_seed and (not seed_email or not seed_password):
        print(
            json.dumps(
                {
                    "ok": False,
                    "base": base,
                    "reason": "seed_credentials_missing",
                },
                ensure_ascii=False,
            )
        )
        return 1

    deadline = time.monotonic() + max(1.0, args.timeout_sec)
    last_code = 0
    attempts = 0
    origin_ok = False

    while time.monotonic() < deadline:
        attempts += 1
        # Phase 1: intentional bad credentials → JSON auth error proves origin.
        code, body, _headers = _post_login(
            base, "x", "y", args.request_timeout_sec
        )
        last_code = code
        if code in EDGE_CODES:
            time.sleep(max(0.2, args.interval_sec))
            continue
        if _is_json_auth_error(code, body):
            origin_ok = True
            if not require_seed:
                print(
                    json.dumps(
                        {
                            "ok": True,
                            "base": base,
                            "http_code": code,
                            "attempts": attempts,
                            "phase": "origin_json_auth_error",
                        },
                        ensure_ascii=False,
                    )
                )
                return 0
            # Phase 2: real seed login through the same public URL.
            scode, sbody, _ = _post_login(
                base, seed_email, seed_password, args.request_timeout_sec
            )
            last_code = scode
            if _seed_login_ok(scode, sbody):
                print(
                    json.dumps(
                        {
                            "ok": True,
                            "base": base,
                            "http_code": scode,
                            "attempts": attempts,
                            "phase": "seed_login",
                            "has_access": True,
                            # Never include access_token / refresh_token.
                            "username": (
                                (sbody.get("me") or {})
                                .get("user", {})
                                .get("username")
                            ),
                        },
                        ensure_ascii=False,
                    )
                )
                return 0
            # Seed login failed with a real origin response — keep trying briefly
            # (tunnel may still be warming) but do not treat 401 as READY forever.
            if scode in EDGE_CODES or scode == 0:
                time.sleep(max(0.2, args.interval_sec))
                continue
            # Persistent auth failure: exit with clear reason (not READY).
            if attempts >= 3 and scode in (400, 401, 403):
                print(
                    json.dumps(
                        {
                            "ok": False,
                            "base": base,
                            "http_code": scode,
                            "attempts": attempts,
                            "reason": "seed_login_rejected",
                            "error": sbody.get("error"),
                            "message": sbody.get("message"),
                            "origin_json_auth_error": True,
                        },
                        ensure_ascii=False,
                    )
                )
                return 1
        time.sleep(max(0.2, args.interval_sec))

    print(
        json.dumps(
            {
                "ok": False,
                "base": base,
                "http_code": last_code,
                "attempts": attempts,
                "reason": "timeout_waiting_for_origin_or_seed_login",
                "edge_or_down": last_code in EDGE_CODES or last_code == 0,
                "origin_json_auth_error": origin_ok,
            },
            ensure_ascii=False,
        )
    )
    return 1


if __name__ == "__main__":
    sys.exit(main())
