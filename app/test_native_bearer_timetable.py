"""Bearer coverage for /api/timetable/* without weakening SPA CSRF."""

from __future__ import annotations

import json

from django.core.cache import cache
from django.test import Client, TestCase, override_settings

from app.models import User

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
class TimetableBearerTests(TestCase):
    def setUp(self):
        cache.clear()
        self.user = User.objects.create_user(
            email="tt@waseda.jp",
            password="pass-tttt-123",
            username="ttuser",
            is_active=True,
        )

    def tearDown(self):
        cache.clear()

    def _login(self) -> str:
        res = Client(REMOTE_ADDR="198.51.100.91").post(
            "/api/v1/native/auth/login/",
            **_json({"email": "tt@waseda.jp", "password": "pass-tttt-123"}),
        )
        self.assertEqual(res.status_code, 200, res.content)
        return res.json()["access_token"]

    def test_cookie_less_bearer_reads_slots(self):
        token = self._login()
        c = Client(REMOTE_ADDR="198.51.100.92")
        res = c.get(
            "/api/timetable/slots/",
            HTTP_AUTHORIZATION=f"Bearer {token}",
        )
        self.assertEqual(res.status_code, 200)
        self.assertIn("slots", res.json())

    def test_cookie_less_bearer_writes_slot_without_csrf(self):
        token = self._login()
        c = Client(REMOTE_ADDR="198.51.100.93")
        res = c.post(
            "/api/timetable/slot/",
            data=json.dumps(
                {
                    "slot_key": "p1-d0",
                    "name": "微積",
                    "room": "11号館",
                    "credits": "2",
                    "memo": "",
                }
            ),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {token}",
        )
        self.assertEqual(res.status_code, 200, res.content)
        self.assertTrue(res.json().get("ok"))

    def test_session_timetable_post_still_requires_csrf(self):
        spa = Client(REMOTE_ADDR="198.51.100.94", enforce_csrf_checks=True)
        spa.get("/api/v1/auth/csrf/")
        csrf = spa.cookies["csrftoken"].value
        login = spa.post(
            "/api/v1/auth/login/",
            data=json.dumps({"email": "tt@waseda.jp", "password": "pass-tttt-123"}),
            content_type="application/json",
            HTTP_X_CSRFTOKEN=csrf,
        )
        self.assertEqual(login.status_code, 200)
        spa.get("/api/v1/auth/csrf/")
        # Missing CSRF → 403
        denied = spa.post(
            "/api/timetable/slot/",
            data=json.dumps(
                {"slot_key": "p1-d1", "name": "x", "room": "", "credits": "0", "memo": ""}
            ),
            content_type="application/json",
        )
        self.assertEqual(denied.status_code, 403)

    def test_junk_bearer_on_timetable_401(self):
        res = Client(REMOTE_ADDR="198.51.100.95").get(
            "/api/timetable/slots/",
            HTTP_AUTHORIZATION="Bearer not-a-jwt",
        )
        self.assertEqual(res.status_code, 401)

    def test_unrelated_non_v1_path_not_bearer_authed(self):
        """Expanding timetable must not open arbitrary /api/* paths."""
        token = self._login()
        # /api/push-token/ is still outside the allowlist.
        res = Client(REMOTE_ADDR="198.51.100.96").post(
            "/api/push-token/",
            data=json.dumps({"token": "fake"}),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {token}",
        )
        # Without session, login_required-style endpoints redirect/401/403 —
        # but must NOT return a successful authenticated write via Bearer.
        self.assertNotEqual(res.status_code, 200)
