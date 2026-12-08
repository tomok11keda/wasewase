#!/usr/bin/env python3
"""Poll a public (tunnel) Django API until it answers — fail closed on 502.

Exit 0 when POST /api/v1/native/auth/login/ returns an origin response
(200/400/401/403/404/405). Cloudflare/edge failures (502/503/52x) and
timeouts keep polling until --timeout-sec.

Never prints tokens or request bodies with credentials.
"""

from __future__ import annotations

import argparse
import json
import sys
import time
import urllib.error
import urllib.request
from urllib.parse import urlparse

# Django answered (even with auth error) — NOT an edge/gateway failure.
OK_CODES = {200, 400, 401, 403, 404, 405}
# Explicitly refused as "not ready" (common Quick Tunnel / origin-down codes).
EDGE_CODES = {0, 502, 503, 520, 521, 522, 523, 524}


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


def probe(base: str, timeout: float) -> int:
    url = f"{base}/api/v1/native/auth/login/"
    req = urllib.request.Request(
        url,
        data=b'{"email":"x","password":"y"}',
        headers={
            "Content-Type": "application/json",
            "Accept": "application/json",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as res:
            return int(res.status)
    except urllib.error.HTTPError as exc:
        return int(exc.code)
    except Exception:
        return 0


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", required=True, help="API base URL")
    parser.add_argument("--timeout-sec", type=float, default=45.0)
    parser.add_argument("--interval-sec", type=float, default=1.0)
    parser.add_argument("--request-timeout-sec", type=float, default=5.0)
    args = parser.parse_args()

    base = _normalize_base(args.base)
    deadline = time.monotonic() + max(1.0, args.timeout_sec)
    last = 0
    attempts = 0
    while time.monotonic() < deadline:
        attempts += 1
        last = probe(base, args.request_timeout_sec)
        if last in OK_CODES:
            print(
                json.dumps(
                    {
                        "ok": True,
                        "base": base,
                        "http_code": last,
                        "attempts": attempts,
                    },
                    ensure_ascii=False,
                )
            )
            return 0
        time.sleep(max(0.2, args.interval_sec))

    print(
        json.dumps(
            {
                "ok": False,
                "base": base,
                "http_code": last,
                "attempts": attempts,
                "reason": "timeout_waiting_for_origin",
                "edge_or_down": last in EDGE_CODES or last == 0,
            },
            ensure_ascii=False,
        )
    )
    return 1


if __name__ == "__main__":
    sys.exit(main())
