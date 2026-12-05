#!/usr/bin/env python3
"""Seed disposable/dev SQLite with synthetic campus data for RN real-API UX.

Never run against production. Creates only fake waseda.jp accounts and content.
Idempotent via fixed usernames.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "wasewase.settings")
os.environ.setdefault("DJANGO_DEBUG", "1")
os.environ.setdefault("WASE_NATIVE_JWT_AUTH_ENABLED", "1")
os.environ.setdefault("BROWSE_MODE_GATE_ENABLED", "0")

import django

django.setup()

from django.db import transaction

from app.dm_services import get_or_create_dm_room
from app.models import TimelinePost, User, UserDirectMessage, UserProfile


PASSWORD = os.environ.get("WASE_DEV_SEED_PASSWORD", "DevOnlyPass123!")
PRIMARY_EMAIL = os.environ.get("WASE_DEV_SEED_EMAIL", "rn-seed@waseda.jp")


def _user(email: str, username: str, name: str) -> User:
    user, created = User.objects.get_or_create(
        email=email,
        defaults={
            "username": username,
            "is_active": True,
        },
    )
    if created:
        user.set_password(PASSWORD)
        user.save(update_fields=["password"])
    else:
        user.set_password(PASSWORD)
        user.is_active = True
        user.save(update_fields=["password", "is_active"])
    profile, _ = UserProfile.objects.get_or_create(user=user)
    if profile.name != name:
        profile.name = name
        profile.save(update_fields=["name"])
    return user


@transaction.atomic
def main() -> int:
    host = ""
    try:
        from django.conf import settings

        name = settings.DATABASES["default"].get("NAME", "")
        host = str(name)
    except Exception:
        host = ""
    blocked = ("onrender", "prod", "wasewase.com")
    if any(b in host.lower() for b in blocked) and "sqlite" not in host.lower():
        print(f"REFUSING suspicious DATABASE NAME: {host}", file=sys.stderr)
        return 2

    primary = _user(PRIMARY_EMAIL, "rnseed", "RN Seed User")
    buddies = [
        _user(f"rn-buddy{i}@waseda.jp", f"rnbuddy{i}", f"Buddy {i}")
        for i in range(1, 6)
    ]

    existing = TimelinePost.objects.filter(author=primary).count()
    target = int(os.environ.get("WASE_DEV_SEED_POSTS", "120"))
    to_create = max(0, target - existing)
    bulk = [
        TimelinePost(
            author=primary,
            body=f"[seed] synthetic post #{existing + i + 1} for feed scroll / perf probe",
        )
        for i in range(to_create)
    ]
    if bulk:
        TimelinePost.objects.bulk_create(bulk)

    for buddy in buddies:
        if TimelinePost.objects.filter(author=buddy).count() < 5:
            TimelinePost.objects.bulk_create(
                [
                    TimelinePost(
                        author=buddy,
                        body=f"[seed] buddy {buddy.username} post {n}",
                    )
                    for n in range(5)
                ]
            )

    # Long 1:1 DM history for scroll/perf reproduction (no PII).
    partner = buddies[0]
    room, _ = get_or_create_dm_room(primary, partner)
    dm_target = int(os.environ.get("WASE_DEV_SEED_DM_MESSAGES", "80"))
    existing_dm = UserDirectMessage.objects.filter(room=room).count()
    dm_bulk = []
    for i in range(max(0, dm_target - existing_dm)):
        sender = primary if i % 2 == 0 else partner
        dm_bulk.append(
            UserDirectMessage(
                room=room,
                sender=sender,
                body=f"[seed] dm history #{existing_dm + i + 1}",
            )
        )
    if dm_bulk:
        UserDirectMessage.objects.bulk_create(dm_bulk)

    print("SEED_OK")
    print(f"PRIMARY_EMAIL={PRIMARY_EMAIL}")
    print(f"PASSWORD={PASSWORD}")
    print(f"PRIMARY_POSTS={TimelinePost.objects.filter(author=primary).count()}")
    print(f"DM_ROOM_ID={room.pk}")
    print(f"DM_MESSAGES={UserDirectMessage.objects.filter(room=room).count()}")
    print(f"DB={host}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
