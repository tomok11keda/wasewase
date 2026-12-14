"""Native JWT auth endpoints — isolated from SPA session login."""

from __future__ import annotations

import json
from datetime import timedelta
from unittest import mock

import jwt
from django.core.cache import cache
from django.test import Client, TestCase, override_settings
from django.utils import timezone

from app.models import NativeRefreshToken, User
from app.native_jwt_services import (
    hash_refresh_secret,
    issue_access_token,
    rotate_refresh_token,
)


def _json(payload: dict) -> dict:
    return {"data": json.dumps(payload), "content_type": "application/json"}


@override_settings(
    WASE_NATIVE_JWT_AUTH_ENABLED=True,
    WASE_JWT_SIGNING_KEY="test-native-jwt-signing-key-not-for-prod",
    WASE_JWT_ACCESS_TTL_SECONDS=900,
    WASE_JWT_REFRESH_TTL_SECONDS=3600,
    EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
    BROWSE_MODE_GATE_ENABLED=False,
)
class NativeJwtAuthTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = Client(REMOTE_ADDR="198.51.100.20")
        self.user = User.objects.create_user(
            email="native-jwt@waseda.jp",
            password="correct-pass-123",
            username="nativejwt",
            is_active=True,
        )
        self.pending = User.objects.create_user(
            email="pending-native@waseda.jp",
            password="correct-pass-123",
            username="pendingnative",
            is_active=False,
        )

    def tearDown(self):
        cache.clear()

    def _login(self, email="native-jwt@waseda.jp", password="correct-pass-123"):
        return self.client.post(
            "/api/v1/native/auth/login/",
            **_json({"email": email, "password": password}),
        )

    def test_feature_flag_off_returns_404(self):
        with override_settings(WASE_NATIVE_JWT_AUTH_ENABLED=False):
            res = self._login()
        self.assertEqual(res.status_code, 404)
        self.assertEqual(res.json()["error"], "native_auth_disabled")

    def test_flag_off_with_browse_gate_is_not_authentication_required(self):
        """Deploy canary: allowlisted native path must reach the view.

        Live Render historically returned 401 authentication_required when
        /api/v1/native was missing from BrowseModeGate allowlist.
        """
        with override_settings(
            WASE_NATIVE_JWT_AUTH_ENABLED=False,
            BROWSE_MODE_GATE_ENABLED=True,
        ):
            res = self._login()
        self.assertEqual(res.status_code, 404, res.content)
        body = res.json()
        self.assertEqual(body.get("error"), "native_auth_disabled")
        self.assertNotEqual(body.get("message"), "authentication_required")

    def test_login_succeeds_when_browse_mode_gate_enabled(self):
        """Anonymous native login must not be blocked as student-data 401."""
        with override_settings(BROWSE_MODE_GATE_ENABLED=True):
            res = self._login()
        self.assertEqual(res.status_code, 200, res.content)
        self.assertTrue(res.json().get("access_token"))

    def test_login_success_issues_tokens_without_session(self):
        res = self._login()
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertTrue(body["ok"])
        self.assertTrue(body["access_token"])
        self.assertTrue(body["refresh_token"])
        self.assertEqual(body["token_type"], "Bearer")
        self.assertTrue(body["me"]["authenticated"])
        self.assertEqual(body["me"]["user"]["email"], "native-jwt@waseda.jp")
        # Must not create a Django session cookie login for SPA.
        self.assertFalse(res.wsgi_request.user.is_authenticated)
        self.assertEqual(NativeRefreshToken.objects.filter(user=self.user).count(), 1)
        # Refresh stored hashed
        row = NativeRefreshToken.objects.get(user=self.user)
        self.assertEqual(row.token_hash, hash_refresh_secret(body["refresh_token"]))
        self.assertNotEqual(row.token_hash, body["refresh_token"])

    def test_login_invalid_credentials(self):
        res = self._login(password="wrong-password")
        self.assertEqual(res.status_code, 400)
        body = res.json()
        self.assertFalse(body["ok"])
        self.assertEqual(body["error"], "invalid_credentials")
        self.assertEqual(NativeRefreshToken.objects.count(), 0)

    def test_unverified_account_returns_pending_token(self):
        res = self._login(email="pending-native@waseda.jp")
        self.assertEqual(res.status_code, 403)
        body = res.json()
        self.assertEqual(body["error"], "email_verification_required")
        self.assertTrue(body.get("pending_token"))
        self.assertEqual(NativeRefreshToken.objects.count(), 0)
        # pending token must not work as access on /me
        me = self.client.get(
            "/api/v1/native/auth/me/",
            HTTP_AUTHORIZATION=f"Bearer {body['pending_token']}",
        )
        self.assertEqual(me.status_code, 401)

    def test_me_with_access_token(self):
        login = self._login().json()
        res = self.client.get(
            "/api/v1/native/auth/me/",
            HTTP_AUTHORIZATION=f"Bearer {login['access_token']}",
        )
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertTrue(body["ok"])
        self.assertTrue(body["me"]["authenticated"])
        self.assertEqual(body["me"]["user"]["id"], self.user.pk)

    def test_me_rejects_missing_and_expired_token(self):
        missing = self.client.get("/api/v1/native/auth/me/")
        self.assertEqual(missing.status_code, 401)

        expired = jwt.encode(
            {
                "sub": str(self.user.pk),
                "typ": "access",
                "jti": "x",
                "iat": 1,
                "exp": 2,
            },
            "test-native-jwt-signing-key-not-for-prod",
            algorithm="HS256",
        )
        res = self.client.get(
            "/api/v1/native/auth/me/",
            HTTP_AUTHORIZATION=f"Bearer {expired}",
        )
        self.assertEqual(res.status_code, 401)
        self.assertEqual(res.json()["error"], "invalid_token")

    def test_refresh_rotates_and_replay_revokes_family(self):
        login = self._login().json()
        old_refresh = login["refresh_token"]
        first = self.client.post(
            "/api/v1/native/auth/refresh/",
            **_json({"refresh_token": old_refresh}),
        )
        self.assertEqual(first.status_code, 200)
        new_refresh = first.json()["refresh_token"]
        self.assertNotEqual(new_refresh, old_refresh)

        # Old refresh reuse → family revoked
        replay = self.client.post(
            "/api/v1/native/auth/refresh/",
            **_json({"refresh_token": old_refresh}),
        )
        self.assertEqual(replay.status_code, 401)
        self.assertEqual(replay.json()["error"], "refresh_reuse")

        # New refresh also dead after family revoke
        after = self.client.post(
            "/api/v1/native/auth/refresh/",
            **_json({"refresh_token": new_refresh}),
        )
        self.assertEqual(after.status_code, 401)

    def test_logout_revokes_refresh(self):
        login = self._login().json()
        out = self.client.post(
            "/api/v1/native/auth/logout/",
            **_json({"refresh_token": login["refresh_token"]}),
            HTTP_AUTHORIZATION=f"Bearer {login['access_token']}",
        )
        self.assertEqual(out.status_code, 200)
        self.assertTrue(out.json()["ok"])
        refresh = self.client.post(
            "/api/v1/native/auth/refresh/",
            **_json({"refresh_token": login["refresh_token"]}),
        )
        self.assertEqual(refresh.status_code, 401)

    def test_spa_session_login_unaffected(self):
        """Existing /api/v1/auth/login still creates a session cookie."""
        res = self.client.post(
            "/api/v1/auth/login/",
            **_json(
                {
                    "email": "native-jwt@waseda.jp",
                    "password": "correct-pass-123",
                }
            ),
        )
        self.assertEqual(res.status_code, 200)
        self.assertTrue(res.json()["ok"])
        me = self.client.get("/api/v1/auth/me/")
        self.assertTrue(me.json()["me"]["authenticated"])
        # Native refresh table untouched by SPA login
        self.assertEqual(NativeRefreshToken.objects.count(), 0)

    def test_tokens_not_echoed_in_response_logs_message_only(self):
        # Smoke: login path does not put tokens into exception messages.
        with self.assertLogs("app.native_auth_api_views", level="INFO") as cm:
            res = self._login()
        self.assertEqual(res.status_code, 200)
        joined = "\n".join(cm.output)
        self.assertNotIn(res.json()["access_token"], joined)
        self.assertNotIn(res.json()["refresh_token"], joined)
        self.assertIn("native_auth.login attempt", joined)

    def test_account_switch_via_revoke_all(self):
        a = self._login().json()
        b = self._login().json()
        self.assertEqual(
            NativeRefreshToken.objects.filter(
                user=self.user, revoked_at__isnull=True
            ).count(),
            2,
        )
        out = self.client.post(
            "/api/v1/native/auth/logout/",
            **_json({"revoke_all": True}),
            HTTP_AUTHORIZATION=f"Bearer {a['access_token']}",
        )
        self.assertEqual(out.status_code, 200)
        self.assertEqual(
            NativeRefreshToken.objects.filter(
                user=self.user, revoked_at__isnull=True
            ).count(),
            0,
        )
        for refresh in (a["refresh_token"], b["refresh_token"]):
            r = self.client.post(
                "/api/v1/native/auth/refresh/",
                **_json({"refresh_token": refresh}),
            )
            self.assertEqual(r.status_code, 401)


@override_settings(
    WASE_NATIVE_JWT_AUTH_ENABLED=True,
    WASE_JWT_SIGNING_KEY="test-native-jwt-signing-key-not-for-prod",
)
class NativeJwtUnitTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            email="unit-jwt@waseda.jp",
            password="pass-12345",
            username="unitjwt",
            is_active=True,
        )

    def test_expired_refresh_rejected(self):
        from app.native_jwt_services import issue_token_pair

        pair = issue_token_pair(self.user)
        row = NativeRefreshToken.objects.get(
            token_hash=hash_refresh_secret(pair.refresh_token)
        )
        row.expires_at = timezone.now() - timedelta(seconds=1)
        row.save(update_fields=["expires_at"])
        with self.assertRaises(Exception) as ctx:
            rotate_refresh_token(pair.refresh_token)
        self.assertEqual(ctx.exception.code, "refresh_expired")
