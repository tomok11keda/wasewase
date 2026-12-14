#!/usr/bin/env python3
"""Read-only canary for native JWT deploy health.

Classifies BrowseModeGate 401 vs JWT-disabled 404 vs reachable auth.

Never sends real passwords from env secrets dumps. Never mutates the server.
"""

from __future__ import annotations

import argparse
import json
import sys
import urllib.error
import urllib.request

DEFAULT_BASE = "https://wasewase.onrender.com"


def _post(url: str, payload: dict) -> tuple[int, dict]:
    data = json.dumps(payload).encode()
    req = urllib.request.Request(
        url,
        data=data,
        headers={
            "Content-Type": "application/json",
            "Accept": "application/json",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=25) as res:
            body = json.loads(res.read().decode() or "{}")
            return res.status, body if isinstance(body, dict) else {}
    except urllib.error.HTTPError as exc:
        raw = exc.read().decode() if exc.fp else ""
        try:
            body = json.loads(raw) if raw else {}
        except json.JSONDecodeError:
            body = {"raw": raw[:160]}
        return exc.code, body if isinstance(body, dict) else {}
    except Exception as exc:  # noqa: BLE001
        return 0, {"error": type(exc).__name__, "message": str(exc)[:120]}


def classify(status: int, body: dict) -> str:
    err = body.get("error")
    msg = body.get("message")
    if status == 401 and err == "unauthorized" and msg == "authentication_required":
        return "GATE_BLOCKED_OR_UNDEPLOYED"
    if status == 404 and err == "native_auth_disabled":
        return "ROUTE_LIVE_JWT_FLAG_OFF"
    if status == 200 and body.get("access_token"):
        return "JWT_LOGIN_OK"
    if status == 400 and err in {"invalid_credentials", "validation_error"}:
        return "ROUTE_LIVE_AUTH_REACHED"
    if status == 403 and err == "csrf_failed":
        return "SPA_COOKIE_ROUTE"
    return f"OTHER status={status} error={err}"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", default=DEFAULT_BASE, help="API origin (no path)")
    parser.add_argument(
        "--email",
        default="probe-not-a-real-user@waseda.jp",
        help="Dummy email (expect invalid_credentials once JWT is on)",
    )
    args = parser.parse_args()
    base = args.base.rstrip("/")

    targets = [
        ("native_login", f"{base}/api/v1/native/auth/login/", {"email": args.email, "password": "x"}),
        ("unknown_api", f"{base}/api/v1/zz-native-probe-missing/", {}),
        ("me_linked_create", f"{base}/api/v1/me/linked-profiles/create/", {}),
    ]

    results = {}
    for name, url, payload in targets:
        status, body = _post(url, payload)
        safe = {
            "status": status,
            "error": body.get("error"),
            "message": body.get("message"),
            "class": classify(status, body),
        }
        results[name] = safe
        print(f"{name}: {json.dumps(safe, ensure_ascii=False)}")

    native = results["native_login"]["class"]
    if native == "GATE_BLOCKED_OR_UNDEPLOYED":
        print(
            "VERDICT: live BrowseModeGate blocks /api/v1/native "
            "(deploy main allowlist+routes, JWT flag still OFF → expect ROUTE_LIVE_JWT_FLAG_OFF)."
        )
        return 2
    if native == "ROUTE_LIVE_JWT_FLAG_OFF":
        print("VERDICT: routes live; set WASE_NATIVE_JWT_AUTH_ENABLED=true only with approval.")
        return 0
    if native in {"JWT_LOGIN_OK", "ROUTE_LIVE_AUTH_REACHED"}:
        print("VERDICT: native auth reachable.")
        return 0
    print("VERDICT: unexpected; inspect class above.")
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
