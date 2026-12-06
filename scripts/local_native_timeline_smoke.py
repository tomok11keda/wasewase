#!/usr/bin/env python3
"""Local/test Django smoke: native JWT login + timeline list (no production).

Usage (from repo root with JWT flag on):
  WASE_NATIVE_JWT_AUTH_ENABLED=1 WASE_JWT_SIGNING_KEY=dev-only \
    python scripts/local_native_timeline_smoke.py
"""

from __future__ import annotations

import json
import os
import sys

import django

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "wasewase.settings")
os.environ.setdefault("WASE_NATIVE_JWT_AUTH_ENABLED", "1")
os.environ.setdefault("WASE_JWT_SIGNING_KEY", "local-dev-jwt-signing-key")
os.environ.setdefault("BROWSE_MODE_GATE_ENABLED", "0")

django.setup()

from django.conf import settings  # noqa: E402
from django.test import Client, override_settings  # noqa: E402
from django.utils import timezone  # noqa: E402

from app.models import TimelinePost, User  # noqa: E402


@override_settings(
    WASE_NATIVE_JWT_AUTH_ENABLED=True,
    WASE_JWT_SIGNING_KEY="local-dev-jwt-signing-key",
    BROWSE_MODE_GATE_ENABLED=False,
    ALLOWED_HOSTS=["*", "testserver", "localhost", "127.0.0.1"],
)
def main() -> int:
    _ = settings  # ensure settings imported for override
    email = "phase2-local@waseda.jp"
    password = "phase2-local-pass-123"
    user, created = User.objects.get_or_create(
        email=email,
        defaults={"username": "phase2local", "is_active": True},
    )
    if created or not user.check_password(password):
        user.set_password(password)
        user.is_active = True
        user.save()
    if TimelinePost.objects.filter(author=user).count() < 3:
        for i in range(3):
            TimelinePost.objects.create(
                author=user,
                body=f"Phase2 local timeline post {i + 1} @ {timezone.now().isoformat()}",
            )

    client = Client(REMOTE_ADDR="127.0.0.1")
    login = client.post(
        "/api/v1/native/auth/login/",
        data=json.dumps({"email": email, "password": password}),
        content_type="application/json",
    )
    if login.status_code != 200:
        print("LOGIN_FAIL", login.status_code, login.content[:500])
        return 1
    tokens = login.json()
    access = tokens["access_token"]
    assert "refresh_token" in tokens

    # Access JWT must not appear in logs — just check response keys.
    print("LOGIN_OK expires_in=", tokens.get("expires_in"))

    feed = client.get(
        "/api/v1/timeline/?feed=all&sort=recommended",
        HTTP_AUTHORIZATION=f"Bearer {access}",
    )
    if feed.status_code != 200:
        print("TIMELINE_FAIL", feed.status_code, feed.content[:500])
        return 1
    body = feed.json()
    assert "posts" in body
    assert "has_more" in body
    assert "next_offset" in body
    print(
        "TIMELINE_OK posts=",
        len(body["posts"]),
        "has_more=",
        body["has_more"],
        "total=",
        body.get("total_count"),
    )

    # Expired / junk bearer
    bad = client.get(
        "/api/v1/timeline/",
        HTTP_AUTHORIZATION="Bearer not-a-jwt",
    )
    assert bad.status_code == 401, bad.status_code
    print("INVALID_BEARER_OK")

    # Refresh rotation once
    refresh = client.post(
        "/api/v1/native/auth/refresh/",
        data=json.dumps({"refresh_token": tokens["refresh_token"]}),
        content_type="application/json",
    )
    assert refresh.status_code == 200, refresh.content
    new_access = refresh.json()["access_token"]
    feed2 = client.get(
        "/api/v1/timeline/",
        HTTP_AUTHORIZATION=f"Bearer {new_access}",
    )
    assert feed2.status_code == 200
    print("REFRESH_AND_TIMELINE_OK")

    # Logout
    out = client.post(
        "/api/v1/native/auth/logout/",
        data=json.dumps({"refresh_token": refresh.json()["refresh_token"]}),
        content_type="application/json",
        HTTP_AUTHORIZATION=f"Bearer {new_access}",
    )
    assert out.status_code == 200
    replay = client.post(
        "/api/v1/native/auth/refresh/",
        data=json.dumps({"refresh_token": refresh.json()["refresh_token"]}),
        content_type="application/json",
    )
    assert replay.status_code == 401
    print("LOGOUT_REVOKE_OK")
    print("SMOKE_PASS")
    return 0


if __name__ == "__main__":
    sys.exit(main())
