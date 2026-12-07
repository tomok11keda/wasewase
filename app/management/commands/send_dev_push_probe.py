"""Isolated-dev FCM probe — never production campaigns / DBs.

Dry-run by default. Requires DJANGO_DEBUG + PUSH_NOTIFICATIONS_ENABLED
credentials and an allowlisted seed email. Refuses DATABASE_URL / Render hosts.
"""

from __future__ import annotations

import os
from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError

from app.models import DevicePushToken
from app.push_services import (
    PushDeliveryOutcome,
    deliver_push_to_user,
    get_firebase_app,
    sendable_fcm_tokens_for_user,
)


# Only these emails may receive probes (iphone-dev seed + explicit opt-in).
DEFAULT_ALLOWLIST = (
    "demo@waseda.jp",
    "rn-buddy1@waseda.jp",
)


def _refuse_production_context() -> None:
    if not settings.DEBUG:
        raise CommandError("REFUSING: DJANGO_DEBUG must be on for send_dev_push_probe")
    db_url = (os.environ.get("DATABASE_URL") or "").strip()
    if db_url and os.environ.get("WASE_ALLOW_DATABASE_URL") != "1":
        raise CommandError(
            "REFUSING: DATABASE_URL is set (possible production). "
            "Unset it or use disposable sqlite for probes."
        )
    db_name = str(settings.DATABASES.get("default", {}).get("NAME") or "")
    blocked = ("onrender", "wasewase.com", "/var/data")
    if any(b in db_name.lower() for b in blocked):
        raise CommandError(f"REFUSING suspicious DATABASE NAME={db_name!r}")
    host = (os.environ.get("RENDER_EXTERNAL_HOSTNAME") or "").strip()
    if host:
        raise CommandError("REFUSING: RENDER_EXTERNAL_HOSTNAME is set")


def _token_prefix(token: str) -> str:
    t = (token or "").strip()
    if len(t) <= 12:
        return "***"
    return f"{t[:8]}…"


class Command(BaseCommand):
    help = (
        "Send a single FCM probe to an allowlisted local seed user "
        "(dry-run unless --send)."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            "--email",
            default=os.environ.get("WASE_DEV_SEED_EMAIL", "demo@waseda.jp"),
            help="Recipient email (must be allowlisted).",
        )
        parser.add_argument(
            "--title",
            default="わせわせ Dev Push",
            help="Notification title",
        )
        parser.add_argument(
            "--body",
            default="隔離Djangoからのテスト通知です",
            help="Notification body",
        )
        parser.add_argument(
            "--link",
            default="/app/notifications",
            help="data.link for RN deep link (Capacitor-style /app/...)",
        )
        parser.add_argument(
            "--send",
            action="store_true",
            help="Actually call FCM (default is dry-run).",
        )
        parser.add_argument(
            "--allow-email",
            action="append",
            default=[],
            help="Extra allowlisted email (repeatable). Still DEBUG-only.",
        )

    def handle(self, *args, **options):
        _refuse_production_context()

        email = (options["email"] or "").strip().lower()
        allow = {e.lower() for e in DEFAULT_ALLOWLIST}
        for extra in options["allow_email"] or []:
            if extra:
                allow.add(extra.strip().lower())
        if email not in allow:
            raise CommandError(
                f"REFUSING: email {email!r} not in allowlist {sorted(allow)}"
            )

        User = get_user_model()
        try:
            user = User.objects.get(email__iexact=email)
        except User.DoesNotExist as exc:
            raise CommandError(f"User not found: {email}") from exc

        creds_ok = bool(
            getattr(settings, "FIREBASE_CREDENTIALS_JSON", "")
            or getattr(settings, "FIREBASE_CREDENTIALS_PATH", "")
        )
        push_flag = bool(getattr(settings, "PUSH_NOTIFICATIONS_ENABLED", False))
        app = get_firebase_app() if push_flag else None

        tokens, skipped_apns = sendable_fcm_tokens_for_user(user)
        rows = DevicePushToken.objects.filter(user_id=user.pk).count()

        self.stdout.write(f"PROBE_USER={email} user_id={user.pk}")
        self.stdout.write(f"DEBUG={settings.DEBUG}")
        self.stdout.write(f"PUSH_NOTIFICATIONS_ENABLED={push_flag}")
        self.stdout.write(f"FIREBASE_CREDS_PRESENT={creds_ok}")
        self.stdout.write(f"FIREBASE_APP_READY={bool(app)}")
        self.stdout.write(f"DEVICE_TOKEN_ROWS={rows}")
        self.stdout.write(f"SENDABLE_FCM_TOKENS={len(tokens)} skipped_apns={skipped_apns}")
        for t in tokens:
            self.stdout.write(f"  token_prefix={_token_prefix(t)}")

        if not options["send"]:
            self.stdout.write(
                self.style.WARNING(
                    "DRY_RUN — pass --send to deliver. No FCM call made."
                )
            )
            return

        if not push_flag:
            raise CommandError(
                "PUSH_NOTIFICATIONS_ENABLED is false "
                "(set env + FIREBASE_CREDENTIALS_PATH/JSON)"
            )
        if not app:
            raise CommandError(
                "Firebase Admin app unavailable — check credentials path/JSON"
            )
        if not tokens:
            raise CommandError(
                "No sendable FCM tokens for user — register from the iPhone first"
            )

        result = deliver_push_to_user(
            user,
            title=options["title"],
            body=options["body"],
            link=options["link"],
            notification_type="dev_probe",
        )
        self.stdout.write(
            f"OUTCOME={result.outcome} success_count={result.success_count} "
            f"reason={result.reason or '-'}"
        )
        if result.outcome == PushDeliveryOutcome.SENT and result.success_count > 0:
            self.stdout.write(self.style.SUCCESS("PROBE_SENT_OK"))
        elif result.outcome == PushDeliveryOutcome.UNKNOWN:
            self.stdout.write(
                self.style.WARNING("PROBE_UNKNOWN (timeout — may still deliver)")
            )
        else:
            raise CommandError(
                f"PROBE_FAILED outcome={result.outcome} reason={result.reason}"
            )
