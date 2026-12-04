"""Exhaustive session × Bearer security matrix for native JWT middleware."""

from __future__ import annotations

import json

from django.core.cache import cache
from django.test import Client, TestCase, override_settings

from app.models import TimelinePost, User


def _json(payload: dict) -> dict:
    return {"data": json.dumps(payload), "content_type": "application/json"}


NATIVE_ON = dict(
    WASE_NATIVE_JWT_AUTH_ENABLED=True,
    WASE_JWT_SIGNING_KEY="test-native-jwt-signing-key-32b-min!!",
    WASE_JWT_ACCESS_TTL_SECONDS=900,
    EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
    BROWSE_MODE_GATE_ENABLED=False,
    ALLOWED_HOSTS=["*", "testserver", "localhost", "127.0.0.1"],
)


@override_settings(**NATIVE_ON)
class BearerSessionSecurityMatrixTests(TestCase):
    def setUp(self):
        cache.clear()
        self.user_a = User.objects.create_user(
            email="sec-a@waseda.jp",
            password="pass-aaaa-123",
            username="seca",
            is_active=True,
        )
        self.user_b = User.objects.create_user(
            email="sec-b@waseda.jp",
            password="pass-bbbb-123",
            username="secb",
            is_active=True,
        )
        self.post_a = TimelinePost.objects.create(author=self.user_a, body="post by A")
        self.post_b = TimelinePost.objects.create(author=self.user_b, body="post by B")

    def tearDown(self):
        cache.clear()

    def _native_login(self, email: str, password: str) -> dict:
        c = Client(REMOTE_ADDR="198.51.100.80")
        res = c.post(
            "/api/v1/native/auth/login/",
            **_json({"email": email, "password": password}),
        )
        self.assertEqual(res.status_code, 200, res.content)
        return res.json()

    def _spa_session(self, email: str, password: str) -> Client:
        spa = Client(REMOTE_ADDR="198.51.100.81", enforce_csrf_checks=True)
        spa.get("/api/v1/auth/csrf/")
        csrf = spa.cookies["csrftoken"].value
        login = spa.post(
            "/api/v1/auth/login/",
            data=json.dumps({"email": email, "password": password}),
            content_type="application/json",
            HTTP_X_CSRFTOKEN=csrf,
        )
        self.assertEqual(login.status_code, 200)
        spa.get("/api/v1/auth/csrf/")
        return spa

    def test_flag_off_native_login_404_and_bearer_ignored(self):
        tokens = self._native_login("sec-a@waseda.jp", "pass-aaaa-123")
        with override_settings(WASE_NATIVE_JWT_AUTH_ENABLED=False):
            disabled = Client(REMOTE_ADDR="198.51.100.82").post(
                "/api/v1/native/auth/login/",
                **_json({"email": "sec-a@waseda.jp", "password": "pass-aaaa-123"}),
            )
            self.assertEqual(disabled.status_code, 404)
            # Bearer must not authenticate timeline mutations when flag off
            c = Client(REMOTE_ADDR="198.51.100.83", enforce_csrf_checks=True)
            res = c.post(
                f"/api/v1/timeline/{self.post_b.pk}/like/",
                content_type="application/json",
                data="{}",
                HTTP_AUTHORIZATION=f"Bearer {tokens['access_token']}",
            )
            # No session + CSRF required (Bearer ignored) → 403 csrf or 401 unauth
            self.assertIn(res.status_code, (401, 403))

    def test_cookie_less_valid_bearer_like_ok(self):
        tokens = self._native_login("sec-a@waseda.jp", "pass-aaaa-123")
        c = Client(REMOTE_ADDR="198.51.100.84")
        res = c.post(
            f"/api/v1/timeline/{self.post_b.pk}/like/",
            content_type="application/json",
            data="{}",
            HTTP_AUTHORIZATION=f"Bearer {tokens['access_token']}",
        )
        self.assertEqual(res.status_code, 200)

    def test_cookie_less_invalid_bearer_401(self):
        c = Client(REMOTE_ADDR="198.51.100.85")
        res = c.get(
            "/api/v1/timeline/",
            HTTP_AUTHORIZATION="Bearer totally-invalid",
        )
        self.assertEqual(res.status_code, 401)
        self.assertEqual(res.json()["error"], "invalid_token")

    def test_cookie_less_expired_bearer_401(self):
        import jwt
        from django.conf import settings

        expired = jwt.encode(
            {
                "sub": str(self.user_a.pk),
                "typ": "access",
                "jti": "expired",
                "iat": 1,
                "exp": 2,
            },
            settings.WASE_JWT_SIGNING_KEY,
            algorithm="HS256",
        )
        c = Client(REMOTE_ADDR="198.51.100.86")
        res = c.get(
            "/api/v1/timeline/",
            HTTP_AUTHORIZATION=f"Bearer {expired}",
        )
        self.assertEqual(res.status_code, 401)

    def test_session_without_csrf_still_403(self):
        spa = self._spa_session("sec-a@waseda.jp", "pass-aaaa-123")
        res = spa.post(
            f"/api/v1/timeline/{self.post_b.pk}/like/",
            content_type="application/json",
            data="{}",
        )
        self.assertEqual(res.status_code, 403)
        self.assertEqual(res.json()["error"], "csrf_failed")

    def test_session_plus_junk_bearer_still_requires_csrf(self):
        spa = self._spa_session("sec-a@waseda.jp", "pass-aaaa-123")
        res = spa.post(
            f"/api/v1/timeline/{self.post_b.pk}/like/",
            content_type="application/json",
            data="{}",
            HTTP_AUTHORIZATION="Bearer junk-token",
        )
        self.assertEqual(res.status_code, 403)
        self.assertEqual(res.json()["error"], "csrf_failed")

    def test_session_plus_valid_foreign_bearer_keeps_session_user(self):
        """Session A + Bearer B + CSRF → act as A, not B."""
        tokens_b = self._native_login("sec-b@waseda.jp", "pass-bbbb-123")
        spa = self._spa_session("sec-a@waseda.jp", "pass-aaaa-123")
        csrf = spa.cookies["csrftoken"].value
        # A cannot delete B's post
        res = spa.delete(
            f"/api/v1/timeline/{self.post_b.pk}/",
            HTTP_X_CSRFTOKEN=csrf,
            HTTP_AUTHORIZATION=f"Bearer {tokens_b['access_token']}",
        )
        self.assertIn(res.status_code, (403, 404))
        self.assertTrue(TimelinePost.objects.filter(pk=self.post_b.pk).exists())
        # A can delete own post
        res_ok = spa.delete(
            f"/api/v1/timeline/{self.post_a.pk}/",
            HTTP_X_CSRFTOKEN=csrf,
            HTTP_AUTHORIZATION=f"Bearer {tokens_b['access_token']}",
        )
        self.assertEqual(res_ok.status_code, 200)

    def test_session_plus_valid_bearer_without_csrf_still_403(self):
        tokens_a = self._native_login("sec-a@waseda.jp", "pass-aaaa-123")
        spa = self._spa_session("sec-a@waseda.jp", "pass-aaaa-123")
        res = spa.post(
            f"/api/v1/timeline/{self.post_b.pk}/like/",
            content_type="application/json",
            data="{}",
            HTTP_AUTHORIZATION=f"Bearer {tokens_a['access_token']}",
        )
        self.assertEqual(res.status_code, 403)
        self.assertEqual(res.json()["error"], "csrf_failed")

    def test_pending_token_cannot_access_timeline(self):
        pending = User.objects.create_user(
            email="sec-pending@waseda.jp",
            password="pass-pend-123",
            username="secpend",
            is_active=False,
        )
        login = Client(REMOTE_ADDR="198.51.100.87").post(
            "/api/v1/native/auth/login/",
            **_json({"email": "sec-pending@waseda.jp", "password": "pass-pend-123"}),
        )
        self.assertEqual(login.status_code, 403)
        pending_token = login.json().get("pending_token")
        self.assertTrue(pending_token)
        res = Client(REMOTE_ADDR="198.51.100.88").get(
            "/api/v1/timeline/",
            HTTP_AUTHORIZATION=f"Bearer {pending_token}",
        )
        self.assertEqual(res.status_code, 401)
        _ = pending  # silence lint
