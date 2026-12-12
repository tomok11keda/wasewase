#!/usr/bin/env python3
"""Unit tests for wait_public_api_health.py (no network to production)."""

from __future__ import annotations

import json
import subprocess
import sys
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

HELPER = Path(__file__).with_name("wait_public_api_health.py")


def _run(base: str, extra: list[str], timeout: float = 8.0) -> subprocess.CompletedProcess:
    return subprocess.run(
        [
            sys.executable,
            str(HELPER),
            "--base",
            base,
            "--timeout-sec",
            "3",
            "--interval-sec",
            "0.2",
            "--request-timeout-sec",
            "1",
            *extra,
        ],
        capture_output=True,
        text=True,
        timeout=timeout,
    )


def _serve(handler_cls) -> tuple[HTTPServer, str]:
    server = HTTPServer(("127.0.0.1", 0), handler_cls)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    host, port = server.server_address
    return server, f"http://{host}:{port}"


def test_json_401_origin_live_without_seed() -> None:
    class H(BaseHTTPRequestHandler):
        def do_POST(self):
            # Consume the request before closing, avoiding TCP resets on macOS.
            self.rfile.read(int(self.headers.get("Content-Length", "0")))
            self.send_response(401)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(b'{"ok":false,"error":"invalid_credentials"}')

        def log_message(self, *_args):
            pass

    server, base = _serve(H)
    try:
        r = _run(base, ["--no-require-seed-login"])
        assert r.returncode == 0, r.stdout + r.stderr
        assert json.loads(r.stdout)["ok"] is True
    finally:
        server.shutdown()


def test_html_400_disallowed_host_not_ready() -> None:
    class H(BaseHTTPRequestHandler):
        def do_POST(self):
            # Consume the request before closing, avoiding TCP resets on macOS.
            self.rfile.read(int(self.headers.get("Content-Length", "0")))
            self.send_response(400)
            self.send_header("Content-Type", "text/html")
            self.end_headers()
            self.wfile.write(b"<h1>Bad Request (400)</h1><p>Invalid HTTP_HOST</p>")

        def log_message(self, *_args):
            pass

    server, base = _serve(H)
    try:
        r = _run(base, ["--no-require-seed-login"])
        assert r.returncode != 0
        assert json.loads(r.stdout.strip().splitlines()[-1])["ok"] is False
    finally:
        server.shutdown()


def test_502_never_ready() -> None:
    class H(BaseHTTPRequestHandler):
        def do_POST(self):
            # Consume the request before closing, avoiding TCP resets on macOS.
            self.rfile.read(int(self.headers.get("Content-Length", "0")))
            self.send_response(502)
            self.end_headers()
            self.wfile.write(b"Bad gateway")

        def log_message(self, *_args):
            pass

    server, base = _serve(H)
    try:
        r = _run(base, ["--no-require-seed-login"])
        assert r.returncode != 0
        payload = json.loads(r.stdout.strip().splitlines()[-1])
        assert payload["ok"] is False
        assert payload["http_code"] == 502
    finally:
        server.shutdown()


def test_seed_login_required_and_tokens_not_logged() -> None:
    class H(BaseHTTPRequestHandler):
        def do_POST(self):
            length = int(self.headers.get("Content-Length", "0"))
            raw = self.rfile.read(length)
            body = json.loads(raw.decode() or "{}")
            if body.get("email") == "demo@waseda.jp":
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(
                    json.dumps(
                        {
                            "ok": True,
                            "access_token": "SECRET_ACCESS_TOKEN",
                            "refresh_token": "SECRET_REFRESH_TOKEN",
                            "me": {"user": {"username": "demo"}},
                        }
                    ).encode()
                )
                return
            self.send_response(401)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(b'{"ok":false,"error":"invalid_credentials"}')

        def log_message(self, *_args):
            pass

    server, base = _serve(H)
    try:
        r = _run(
            base,
            [
                "--seed-email",
                "demo@waseda.jp",
                "--seed-password",
                "demo-pass-123",
            ],
        )
        assert r.returncode == 0, r.stdout + r.stderr
        payload = json.loads(r.stdout)
        assert payload["ok"] is True
        assert payload["phase"] == "seed_login"
        assert "SECRET_ACCESS_TOKEN" not in r.stdout
        assert "SECRET_REFRESH_TOKEN" not in r.stdout
    finally:
        server.shutdown()


def test_seed_login_rejected_is_not_ready() -> None:
    class H(BaseHTTPRequestHandler):
        def do_POST(self):
            # Consume the request before closing, avoiding TCP resets on macOS.
            self.rfile.read(int(self.headers.get("Content-Length", "0")))
            self.send_response(401)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(b'{"ok":false,"error":"invalid_credentials"}')

        def log_message(self, *_args):
            pass

    server, base = _serve(H)
    try:
        r = _run(
            base,
            [
                "--seed-email",
                "demo@waseda.jp",
                "--seed-password",
                "wrong-password",
            ],
            timeout=10.0,
        )
        assert r.returncode != 0
        payload = json.loads(r.stdout.strip().splitlines()[-1])
        assert payload["ok"] is False
        assert payload.get("reason") == "seed_login_rejected"
    finally:
        server.shutdown()


def main() -> int:
    tests = [
        test_json_401_origin_live_without_seed,
        test_html_400_disallowed_host_not_ready,
        test_502_never_ready,
        test_seed_login_required_and_tokens_not_logged,
        test_seed_login_rejected_is_not_ready,
    ]
    failed = 0
    for fn in tests:
        try:
            fn()
            print(f"PASS {fn.__name__}")
        except Exception as exc:
            failed += 1
            print(f"FAIL {fn.__name__}: {exc}")
    if failed:
        print(f"FAILED {failed}/{len(tests)}")
        return 1
    print(f"OK {len(tests)}/{len(tests)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
