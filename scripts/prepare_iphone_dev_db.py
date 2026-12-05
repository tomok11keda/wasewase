#!/usr/bin/env python3
"""Prepare disposable iPhone-dev SQLite: migrate + seed + login smoke.

Never targets production. Refuses DATABASE_URL / suspicious paths.
Idempotent. Does not print passwords in CI if WASE_DEV_QUIET=1.
"""

from __future__ import annotations

import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

# Canonical local-only accounts (must match mobile login defaults for live mode).
DEV_PRIMARY_EMAIL = os.environ.get("WASE_DEV_SEED_EMAIL", "demo@waseda.jp")
DEV_PRIMARY_PASSWORD = os.environ.get("WASE_DEV_SEED_PASSWORD", "demo-pass-123")
DEV_PARTNER_EMAIL = os.environ.get("WASE_DEV_PARTNER_EMAIL", "rn-buddy1@waseda.jp")
DEV_PARTNER_PASSWORD = os.environ.get(
    "WASE_DEV_PARTNER_PASSWORD", DEV_PRIMARY_PASSWORD
)


def _refuse_production_db() -> None:
    url = (os.environ.get("DATABASE_URL") or "").strip()
    if url:
        low = url.lower()
        if any(
            x in low
            for x in (
                "onrender",
                "amazonaws",
                "supabase",
                "neon.tech",
                "wasewase.com",
                "postgres://",
                "postgresql://",
            )
        ):
            raise SystemExit(
                f"REFUSING DATABASE_URL for iPhone-dev prepare: {url.split('@')[-1]}"
            )
        # Any DATABASE_URL can divert from disposable sqlite — require explicit override.
        if os.environ.get("WASE_ALLOW_DATABASE_URL") != "1":
            raise SystemExit(
                "REFUSING DATABASE_URL (unset it for local sqlite). "
                "Set WASE_ALLOW_DATABASE_URL=1 only for intentional non-sqlite test DBs."
            )

    path = os.environ.get("DATABASE_PATH") or os.environ.get("WASE_TEST_SQLITE") or ""
    if path:
        low = path.lower()
        if any(x in low for x in ("/var/data", "render", "prod")):
            raise SystemExit(f"REFUSING suspicious DATABASE_PATH: {path}")


def _ensure_env() -> Path:
    data_dir = ROOT / ".data"
    data_dir.mkdir(parents=True, exist_ok=True)
    db_path = Path(
        os.environ.get("DATABASE_PATH")
        or os.environ.get("WASE_TEST_SQLITE")
        or (data_dir / "iphone-dev.sqlite3")
    ).resolve()
    os.environ["DATABASE_PATH"] = str(db_path)
    os.environ.pop("DATABASE_URL", None)  # force sqlite path above
    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "wasewase.settings")
    os.environ.setdefault("DJANGO_DEBUG", "1")
    os.environ.setdefault("WASE_NATIVE_JWT_AUTH_ENABLED", "1")
    os.environ.setdefault(
        "WASE_JWT_SIGNING_KEY", "local-dev-jwt-signing-key-32bytes-min"
    )
    os.environ.setdefault("BROWSE_MODE_GATE_ENABLED", "0")
    os.environ.setdefault("PYTHONPATH", str(ROOT))
    # Align seed script defaults with login UI demo credentials.
    os.environ["WASE_DEV_SEED_EMAIL"] = DEV_PRIMARY_EMAIL
    os.environ["WASE_DEV_SEED_PASSWORD"] = DEV_PRIMARY_PASSWORD
    return db_path


def _migrate() -> None:
    sys.path.insert(0, str(ROOT))
    import django
    from django.core.management import call_command

    django.setup()
    call_command("migrate", interactive=False, verbosity=1)


def _seed() -> None:
    # Import seeder module without triggering its CLI SystemExit path twice.
    import importlib.util

    path = ROOT / "scripts" / "seed_dev_synthetic_data.py"
    spec = importlib.util.spec_from_file_location("seed_dev_synthetic_data", path)
    if spec is None or spec.loader is None:
        raise RuntimeError("Cannot load seed_dev_synthetic_data.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    code = mod.main()
    if code:
        raise SystemExit(code)


def _login_probe(base: str) -> dict:
    """POST login; never log tokens/passwords."""
    payload = json.dumps(
        {"email": DEV_PRIMARY_EMAIL, "password": DEV_PRIMARY_PASSWORD}
    ).encode()
    req = urllib.request.Request(
        f"{base.rstrip('/')}/api/v1/native/auth/login/",
        data=payload,
        headers={"Content-Type": "application/json", "Accept": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as res:
            body = json.loads(res.read().decode() or "{}")
            status = res.status
    except urllib.error.HTTPError as exc:
        raw = exc.read().decode() if exc.fp else ""
        try:
            body = json.loads(raw) if raw else {}
        except json.JSONDecodeError:
            body = {"raw": raw[:200]}
        status = exc.code
    except Exception as exc:  # noqa: BLE001
        return {"ok": False, "status": 0, "error": type(exc).__name__}

    has_access = bool(body.get("access_token"))
    safe = {
        "ok": status == 200 and has_access and body.get("ok") is True,
        "status": status,
        "error": body.get("error"),
        "has_access_token": has_access,
        "has_pending_token": bool(body.get("pending_token")),
        "username": (body.get("me") or {}).get("user", {}).get("username"),
    }
    # Explicitly drop secrets if somehow present in debug dumps.
    for k in ("access_token", "refresh_token", "pending_token", "password"):
        body.pop(k, None)
    return safe


def main() -> int:
    quiet = os.environ.get("WASE_DEV_QUIET") == "1"
    _refuse_production_db()
    db_path = _ensure_env()
    print(f"PREPARE_DB={db_path}")

    _migrate()
    _seed()

    # Optional live probe when server already up.
    base = os.environ.get("EXPO_PUBLIC_API_BASE_URL", "").strip()
    if base and os.environ.get("WASE_SKIP_LOGIN_PROBE") != "1":
        result = _login_probe(base)
        print("LOGIN_PROBE", json.dumps(result, ensure_ascii=False))
        if not result.get("ok"):
            return 1

    creds_path = ROOT / ".data" / "iphone-dev-accounts.txt"
    creds_path.write_text(
        "\n".join(
            [
                "# Local iPhone-dev accounts ONLY — never production",
                f"PRIMARY_EMAIL={DEV_PRIMARY_EMAIL}",
                f"PRIMARY_PASSWORD={DEV_PRIMARY_PASSWORD}",
                f"PARTNER_EMAIL={DEV_PARTNER_EMAIL}",
                f"PARTNER_PASSWORD={DEV_PARTNER_PASSWORD}",
                f"DATABASE_PATH={db_path}",
                "",
            ]
        ),
        encoding="utf-8",
    )
    print(f"ACCOUNTS_FILE={creds_path}")
    if not quiet:
        print(f"PRIMARY_EMAIL={DEV_PRIMARY_EMAIL}")
        print(f"PRIMARY_PASSWORD={DEV_PRIMARY_PASSWORD}")
        print(f"PARTNER_EMAIL={DEV_PARTNER_EMAIL}")
    print("PREPARE_OK")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
