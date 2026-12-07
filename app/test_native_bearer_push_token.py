"""Bearer coverage for /api/push-token/ without weakening SPA CSRF."""

from __future__ import annotations

import json

from django.core.cache import cache
from django.test import Client, TestCase, override_settings

from app.models import DevicePushToken, User

NATIVE_ON = dict(
    WASE_NATIVE_JWT_AUTH_ENABLED=True,
    WASE_JWT_SIGNING_KEY="test-native-jwt-signing-key-32b-min!!",
    WASE_JWT_ACCESS_TTL_SECONDS=900,
    EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
    BROWSE_MODE_GATE_ENABLED=False,
    ALLOWED_HOSTS=["*", "testserver", "localhost", "127.0.0.1"],
)


def _json(payload: dict) -> dict:
    return {"data": json.dumps(payload), "content_type": "application/json"}


@override_settings(**NATIVE_ON)
class PushTokenBearerTests(TestCase):
    def setUp(self):
        cache.clear()
        self.user_a = User.objects.create_user(
            email="push-a@waseda.jp",
            password="pass-push-aaa",
            username="pusha",
            is_active=True,
        )
        self.user_b = User.objects.create_user(
            email="push-b@waseda.jp",
            password="pass-push-bbb",
            username="pushb",
            is_active=True,
        )

    def tearDown(self):
        cache.clear()

    def _login(self, email: str, password: str) -> str:
        res = Client(REMOTE_ADDR="198.51.100.110").post(
            "/api/v1/native/auth/login/",
            **_json({"email": email, "password": password}),
        )
        self.assertEqual(res.status_code, 200, res.content)
        return res.json()["access_token"]

    def test_cookie_less_bearer_registers_token(self):
        token = self._login("push-a@waseda.jp", "pass-push-aaa")
        c = Client(REMOTE_ADDR="198.51.100.111")
        res = c.post(
            "/api/push-token/",
            data=json.dumps(
                {"token": "fcm-token-user-a-device-1", "platform": "ios"}
            ),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {token}",
        )
        self.assertEqual(res.status_code, 200, res.content)
        body = res.json()
        self.assertTrue(body.get("ok"))
        self.assertEqual(body.get("platform"), "ios")
        row = DevicePushToken.objects.get(token="fcm-token-user-a-device-1")
        self.assertEqual(row.user_id, self.user_a.pk)

    def test_duplicate_register_updates_same_user(self):
        token = self._login("push-a@waseda.jp", "pass-push-aaa")
        c = Client(REMOTE_ADDR="198.51.100.112")
        for _ in range(2):
            res = c.post(
                "/api/push-token/",
                data=json.dumps({"token": "fcm-dup-a", "platform": "ios"}),
                content_type="application/json",
                HTTP_AUTHORIZATION=f"Bearer {token}",
            )
            self.assertEqual(res.status_code, 200)
        self.assertEqual(
            DevicePushToken.objects.filter(token="fcm-dup-a").count(), 1
        )

    def test_token_moves_to_new_bearer_user(self):
        """Same FCM token reassigned to the authenticated user (existing SPA behavior)."""
        tok_a = self._login("push-a@waseda.jp", "pass-push-aaa")
        Client(REMOTE_ADDR="198.51.100.113").post(
            "/api/push-token/",
            data=json.dumps({"token": "fcm-shared", "platform": "android"}),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {tok_a}",
        )
        tok_b = self._login("push-b@waseda.jp", "pass-push-bbb")
        res = Client(REMOTE_ADDR="198.51.100.114").post(
            "/api/push-token/",
            data=json.dumps({"token": "fcm-shared", "platform": "android"}),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {tok_b}",
        )
        self.assertEqual(res.status_code, 200)
        row = DevicePushToken.objects.get(token="fcm-shared")
        self.assertEqual(row.user_id, self.user_b.pk)

    def test_bearer_unregister_on_delete(self):
        token = self._login("push-a@waseda.jp", "pass-push-aaa")
        c = Client(REMOTE_ADDR="198.51.100.115")
        c.post(
            "/api/push-token/",
            data=json.dumps({"token": "fcm-to-delete", "platform": "ios"}),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {token}",
        )
        res = c.delete(
            "/api/push-token/",
            data=json.dumps({"token": "fcm-to-delete"}),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {token}",
        )
        self.assertEqual(res.status_code, 200, res.content)
        self.assertTrue(res.json().get("ok"))
        self.assertTrue(res.json().get("removed"))
        self.assertFalse(
            DevicePushToken.objects.filter(token="fcm-to-delete").exists()
        )

    def test_user_cannot_unregister_others_token_via_wrong_owner_semantics(self):
        """Unregister only removes when token belongs to request.user."""
        tok_a = self._login("push-a@waseda.jp", "pass-push-aaa")
        Client(REMOTE_ADDR="198.51.100.116").post(
            "/api/push-token/",
            data=json.dumps({"token": "fcm-a-only", "platform": "ios"}),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {tok_a}",
        )
        tok_b = self._login("push-b@waseda.jp", "pass-push-bbb")
        res = Client(REMOTE_ADDR="198.51.100.117").delete(
            "/api/push-token/",
            data=json.dumps({"token": "fcm-a-only"}),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {tok_b}",
        )
        self.assertEqual(res.status_code, 200)
        self.assertFalse(res.json().get("removed"))
        self.assertTrue(
            DevicePushToken.objects.filter(
                token="fcm-a-only", user=self.user_a
            ).exists()
        )

    def test_session_post_still_requires_csrf(self):
        spa = Client(REMOTE_ADDR="198.51.100.118", enforce_csrf_checks=True)
        spa.get("/api/v1/auth/csrf/")
        csrf = spa.cookies["csrftoken"].value
        login = spa.post(
            "/api/v1/auth/login/",
            data=json.dumps(
                {"email": "push-a@waseda.jp", "password": "pass-push-aaa"}
            ),
            content_type="application/json",
            HTTP_X_CSRFTOKEN=csrf,
        )
        self.assertEqual(login.status_code, 200)
        spa.get("/api/v1/auth/csrf/")
        denied = spa.post(
            "/api/push-token/",
            data=json.dumps({"token": "fcm-spa", "platform": "ios"}),
            content_type="application/json",
        )
        self.assertEqual(denied.status_code, 403)

    def test_junk_bearer_401(self):
        res = Client(REMOTE_ADDR="198.51.100.119").post(
            "/api/push-token/",
            data=json.dumps({"token": "x", "platform": "ios"}),
            content_type="application/json",
            HTTP_AUTHORIZATION="Bearer not-valid",
        )
        self.assertEqual(res.status_code, 401)
