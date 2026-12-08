#!/usr/bin/env python3
"""Safe push-dev doctor — never prints secrets or full FCM tokens.

Checks isolated sqlite + Firebase Admin readiness for send_dev_push_probe.
Accepts DATABASE_PATH or DATABASE_URL=sqlite:///…/.data/iphone-dev*.sqlite3.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def main() -> int:
    os.chdir(ROOT)
    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "wasewase.settings")

    # Prefer disposable iphone-dev DB if neither DATABASE_URL nor DATABASE_PATH set.
    if not (os.environ.get("DATABASE_URL") or "").strip():
        default_db = ROOT / ".data" / "iphone-dev.sqlite3"
        if default_db.is_file() and not os.environ.get("DATABASE_PATH"):
            os.environ["DATABASE_PATH"] = str(default_db)

    import django

    django.setup()
    from django.conf import settings
    from django.contrib.auth import get_user_model

    from app.dev_push_safety import DevPushSafetyError, assert_isolated_dev_push_context
    from app.models import DevicePushToken
    from app.push_services import get_firebase_app, sendable_fcm_tokens_for_user

    print("=== WaseWase push-dev doctor (no secrets) ===")
    print(f"DEBUG={settings.DEBUG}")
    print(f"DATABASE_URL_SET={bool((os.environ.get('DATABASE_URL') or '').strip())}")
    print(
        f"RENDER_EXTERNAL_HOSTNAME_SET="
        f"{bool((os.environ.get('RENDER_EXTERNAL_HOSTNAME') or '').strip())}"
    )
    db_name = str(settings.DATABASES.get("default", {}).get("NAME") or "")
    print(f"DATABASE_ENGINE={settings.DATABASES.get('default', {}).get('ENGINE')}")
    print(f"DATABASE_NAME_BASENAME={Path(db_name).name if db_name else '-'}")

    try:
        info = assert_isolated_dev_push_context()
        print(f"ISOLATED_SQLITE_OK=True basename={info.basename}")
        isolated_ok = True
    except DevPushSafetyError as exc:
        print(f"ISOLATED_SQLITE_OK=False reason={exc}")
        isolated_ok = False

    path = (getattr(settings, "FIREBASE_CREDENTIALS_PATH", "") or "").strip()
    json_set = bool((getattr(settings, "FIREBASE_CREDENTIALS_JSON", "") or "").strip())
    path_exists = bool(path) and Path(path).expanduser().is_file()
    print(f"FIREBASE_CREDENTIALS_PATH_SET={bool(path)}")
    print(f"FIREBASE_CREDENTIALS_PATH_EXISTS={path_exists}")
    print(f"FIREBASE_CREDENTIALS_JSON_SET={json_set}")
    print(
        f"PUSH_NOTIFICATIONS_ENABLED="
        f"{bool(getattr(settings, 'PUSH_NOTIFICATIONS_ENABLED', False))}"
    )

    app = (
        get_firebase_app()
        if getattr(settings, "PUSH_NOTIFICATIONS_ENABLED", False)
        else None
    )
    print(f"FIREBASE_APP_READY={bool(app)}")

    email = (os.environ.get("WASE_DEV_SEED_EMAIL") or "demo@waseda.jp").strip().lower()
    User = get_user_model()
    user = User.objects.filter(email__iexact=email).first()
    print(f"SEED_USER_PRESENT={bool(user)} email={email}")
    if user:
        rows = DevicePushToken.objects.filter(user_id=user.pk).count()
        tokens, skipped = sendable_fcm_tokens_for_user(user)
        print(f"DEVICE_TOKEN_ROWS={rows}")
        print(f"SENDABLE_FCM_TOKENS={len(tokens)} skipped_apns={skipped}")
        for t in tokens:
            prefix = f"{t[:8]}…" if len(t) > 12 else "***"
            print(f"  token_prefix={prefix}")

    ios_plist = ROOT / "mobile" / "config" / "firebase" / "GoogleService-Info.plist"
    print(f"IOS_GOOGLESERVICE_PLIST_PRESENT={ios_plist.is_file()}")

    missing = []
    if not isolated_ok:
        missing.append(
            "isolated sqlite under .data/iphone-dev*.sqlite3 "
            "(DATABASE_PATH or sqlite DATABASE_URL)"
        )
    if not settings.DEBUG:
        missing.append("DJANGO_DEBUG=1 required for probes")
    if not (path_exists or json_set):
        missing.append(
            "FIREBASE_CREDENTIALS_PATH (service-account JSON file) "
            "or FIREBASE_CREDENTIALS_JSON"
        )
    if not getattr(settings, "PUSH_NOTIFICATIONS_ENABLED", False):
        missing.append("PUSH_NOTIFICATIONS_ENABLED=1 (with credentials)")
    if not ios_plist.is_file():
        missing.append(
            "mobile/config/firebase/GoogleService-Info.plist "
            "(Mac local / EAS archive — not committed)"
        )

    print("---")
    if missing:
        print("MISSING_FOR_DELIVERY:")
        for m in missing:
            print(f"  - {m}")
        print("HOW_TO:")
        print("  1. Place Firebase Admin service account JSON outside git")
        print("  2. export FIREBASE_CREDENTIALS_PATH=/absolute/path/sa.json")
        print("  3. export PUSH_NOTIFICATIONS_ENABLED=1")
        print("  4. Point at isolated sqlite (same DB doctor + probe share):")
        print("       export DATABASE_PATH=$PWD/.data/iphone-dev.sqlite3")
        print("     or:")
        print(
            "       export DATABASE_URL=sqlite:///$PWD/.data/iphone-dev.sqlite3"
        )
        print("  5. Register token from iPhone, then probe:push / probe:push:send")
        return 1

    print("DOCTOR_CREDS_OK (device delivery still requires iPhone registration)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
