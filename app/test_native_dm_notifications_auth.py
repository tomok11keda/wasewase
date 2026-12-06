"""Authorization tests: DM + notifications with Bearer (no cross-user access)."""

from __future__ import annotations

import json

from django.core.cache import cache
from django.test import Client, TestCase, override_settings

from app.models import Notification, User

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
class DmNotificationsAuthTests(TestCase):
    def setUp(self):
        cache.clear()
        self.a = User.objects.create_user(
            email="dm-a@waseda.jp",
            password="pass-dm-aaaa",
            username="dma",
            is_active=True,
        )
        self.b = User.objects.create_user(
            email="dm-b@waseda.jp",
            password="pass-dm-bbbb",
            username="dmb",
            is_active=True,
        )
        self.c = User.objects.create_user(
            email="dm-c@waseda.jp",
            password="pass-dm-cccc",
            username="dmc",
            is_active=True,
        )

    def tearDown(self):
        cache.clear()

    def _token(self, email: str, password: str) -> str:
        res = Client(REMOTE_ADDR="198.51.100.130").post(
            "/api/v1/native/auth/login/",
            **_json({"email": email, "password": password}),
        )
        self.assertEqual(res.status_code, 200, res.content)
        return res.json()["access_token"]

    def test_start_dm_and_send_as_participants(self):
        tok_a = self._token("dm-a@waseda.jp", "pass-dm-aaaa")
        c = Client(REMOTE_ADDR="198.51.100.131")
        start = c.post(
            "/api/v1/dm/start/",
            data=json.dumps({"user_id": self.b.pk}),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {tok_a}",
        )
        self.assertEqual(start.status_code, 200, start.content)
        room_id = start.json()["room_id"]
        send = c.post(
            f"/api/v1/dm/rooms/{room_id}/messages/send/",
            data=json.dumps({"body": "hello from A"}),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {tok_a}",
        )
        self.assertEqual(send.status_code, 201, send.content)
        tok_b = self._token("dm-b@waseda.jp", "pass-dm-bbbb")
        room_b = Client(REMOTE_ADDR="198.51.100.132").get(
            f"/api/v1/dm/rooms/{room_id}/",
            HTTP_AUTHORIZATION=f"Bearer {tok_b}",
        )
        self.assertEqual(room_b.status_code, 200)
        bodies = [m["body"] for m in room_b.json().get("messages", [])]
        self.assertIn("hello from A", bodies)

    def test_outsider_cannot_read_or_send_dm(self):
        tok_a = self._token("dm-a@waseda.jp", "pass-dm-aaaa")
        start = Client(REMOTE_ADDR="198.51.100.133").post(
            "/api/v1/dm/start/",
            data=json.dumps({"user_id": self.b.pk}),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {tok_a}",
        )
        room_id = start.json()["room_id"]
        tok_c = self._token("dm-c@waseda.jp", "pass-dm-cccc")
        outsider = Client(REMOTE_ADDR="198.51.100.134")
        read = outsider.get(
            f"/api/v1/dm/rooms/{room_id}/",
            HTTP_AUTHORIZATION=f"Bearer {tok_c}",
        )
        self.assertIn(read.status_code, (403, 404))
        send = outsider.post(
            f"/api/v1/dm/rooms/{room_id}/messages/send/",
            data=json.dumps({"body": "intrusion"}),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {tok_c}",
        )
        self.assertIn(send.status_code, (403, 404))

    def test_notifications_are_recipient_scoped(self):
        Notification.objects.create(
            recipient=self.a, message="A only ping", link="/app/"
        )
        Notification.objects.create(
            recipient=self.b, message="B only ping", link="/app/"
        )
        tok_a = self._token("dm-a@waseda.jp", "pass-dm-aaaa")
        res = Client(REMOTE_ADDR="198.51.100.135").get(
            "/api/v1/notifications/?mark_read=0",
            HTTP_AUTHORIZATION=f"Bearer {tok_a}",
        )
        self.assertEqual(res.status_code, 200)
        messages = [n["message"] for n in res.json().get("notifications", [])]
        self.assertIn("A only ping", messages)
        self.assertNotIn("B only ping", messages)

    def test_mark_read_only_affects_own_notifications(self):
        na = Notification.objects.create(
            recipient=self.a, message="A unread", link="/app/", is_read=False
        )
        nb = Notification.objects.create(
            recipient=self.b, message="B unread", link="/app/", is_read=False
        )
        tok_a = self._token("dm-a@waseda.jp", "pass-dm-aaaa")
        res = Client(REMOTE_ADDR="198.51.100.136").post(
            "/api/v1/notifications/mark-read/",
            data="{}",
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {tok_a}",
        )
        self.assertEqual(res.status_code, 200)
        na.refresh_from_db()
        nb.refresh_from_db()
        self.assertTrue(na.is_read)
        self.assertFalse(nb.is_read)
