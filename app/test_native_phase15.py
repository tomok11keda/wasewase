"""Phase 1.5: native signup/OTP/reset, Bearer timeline, SPA session regression."""

from __future__ import annotations

import json
from datetime import timedelta

from django.contrib.auth.hashers import make_password
from django.core import mail
from django.core.cache import cache
from django.test import Client, TestCase, override_settings
from django.utils import timezone

from app.account_identity_services import create_linked_profile, ensure_identity
from app.models import (
    NativeRefreshToken,
    PasswordResetOTP,
    SignupOTP,
    TimelinePost,
    User,
)
from app.otp_services import create_and_send_password_reset_otp, create_and_send_signup_otp


def _json(payload: dict) -> dict:
    return {"data": json.dumps(payload), "content_type": "application/json"}


NATIVE_SETTINGS = dict(
    WASE_NATIVE_JWT_AUTH_ENABLED=True,
    WASE_JWT_SIGNING_KEY="test-native-jwt-signing-key-not-for-prod",
    WASE_JWT_ACCESS_TTL_SECONDS=900,
    WASE_JWT_REFRESH_TTL_SECONDS=3600,
    EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
    BROWSE_MODE_GATE_ENABLED=False,
    DEFAULT_FROM_EMAIL="test@example.com",
)


@override_settings(**NATIVE_SETTINGS)
class NativeSignupOtpResetTests(TestCase):
    def setUp(self):
        cache.clear()
        mail.outbox.clear()
        self.client = Client(REMOTE_ADDR="198.51.100.40")

    def tearDown(self):
        cache.clear()

    def _force_otp(self, user, code="123456", *, reset=False):
        model = PasswordResetOTP if reset else SignupOTP
        model.objects.update_or_create(
            user=user,
            defaults={
                "code_hash": make_password(code),
                "expires_at": timezone.now() + timedelta(minutes=10),
                "failed_attempts": 0,
            },
        )
        return code

    def test_signup_verify_issues_tokens_without_spa_session(self):
        res = self.client.post(
            "/api/v1/native/auth/signup/",
            **_json(
                {
                    "email": "native-signup@waseda.jp",
                    "password1": "test-pass-12345",
                    "password2": "test-pass-12345",
                    "accept_terms": True,
                }
            ),
        )
        self.assertEqual(res.status_code, 201)
        body = res.json()
        self.assertTrue(body["pending_token"])
        user = User.objects.get(email="native-signup@waseda.jp")
        self.assertFalse(user.is_active)
        code = self._force_otp(user)

        verify = self.client.post(
            "/api/v1/native/auth/verify/",
            **_json({"pending_token": body["pending_token"], "code": code}),
        )
        self.assertEqual(verify.status_code, 200)
        vbody = verify.json()
        self.assertTrue(vbody["ok"])
        self.assertTrue(vbody["access_token"])
        user.refresh_from_db()
        self.assertTrue(user.is_active)
        # No Django session established
        me_session = self.client.get("/api/v1/auth/me/")
        self.assertFalse(me_session.json()["me"]["authenticated"])

        me_native = self.client.get(
            "/api/v1/native/auth/me/",
            HTTP_AUTHORIZATION=f"Bearer {vbody['access_token']}",
        )
        self.assertEqual(me_native.status_code, 200)
        self.assertTrue(me_native.json()["me"]["authenticated"])

    def test_password_reset_flow_revokes_refresh(self):
        user = User.objects.create_user(
            email="reset-native@waseda.jp",
            password="old-pass-12345",
            username="resetnative",
            is_active=True,
        )
        login = self.client.post(
            "/api/v1/native/auth/login/",
            **_json(
                {"email": "reset-native@waseda.jp", "password": "old-pass-12345"}
            ),
        ).json()
        self.assertTrue(login["refresh_token"])

        req = self.client.post(
            "/api/v1/native/auth/password-reset/",
            **_json({"email": "reset-native@waseda.jp"}),
        )
        self.assertEqual(req.status_code, 200)
        reset_token = req.json()["reset_token"]
        code = self._force_otp(user, code="654321", reset=True)

        verified = self.client.post(
            "/api/v1/native/auth/password-reset/verify/",
            **_json({"reset_token": reset_token, "code": code}),
        )
        self.assertEqual(verified.status_code, 200)
        verified_token = verified.json()["reset_verified_token"]

        set_res = self.client.post(
            "/api/v1/native/auth/password-reset/set/",
            **_json(
                {
                    "reset_verified_token": verified_token,
                    "password1": "new-pass-12345",
                    "password2": "new-pass-12345",
                }
            ),
        )
        self.assertEqual(set_res.status_code, 200)
        user.refresh_from_db()
        self.assertTrue(user.check_password("new-pass-12345"))
        self.assertEqual(
            NativeRefreshToken.objects.filter(
                user=user, revoked_at__isnull=True
            ).count(),
            0,
        )
        replay = self.client.post(
            "/api/v1/native/auth/refresh/",
            **_json({"refresh_token": login["refresh_token"]}),
        )
        self.assertEqual(replay.status_code, 401)

    def test_switch_profile_issues_new_tokens(self):
        main = User.objects.create_user(
            email="switch-main@waseda.jp",
            password="pass-12345",
            username="switchmain",
            is_active=True,
        )
        ensure_identity(main)
        alt = create_linked_profile(main, username="switchalt", display_name="Alt")
        login = self.client.post(
            "/api/v1/native/auth/login/",
            **_json({"email": "switch-main@waseda.jp", "password": "pass-12345"}),
        ).json()
        switched = self.client.post(
            "/api/v1/native/auth/switch-profile/",
            **_json(
                {
                    "user_id": alt.pk,
                    "refresh_token": login["refresh_token"],
                }
            ),
            HTTP_AUTHORIZATION=f"Bearer {login['access_token']}",
        )
        self.assertEqual(switched.status_code, 200)
        body = switched.json()
        self.assertEqual(body["me"]["user"]["id"], alt.pk)
        self.assertNotEqual(body["access_token"], login["access_token"])
        # Old refresh dead
        old = self.client.post(
            "/api/v1/native/auth/refresh/",
            **_json({"refresh_token": login["refresh_token"]}),
        )
        self.assertEqual(old.status_code, 401)
        # Cross-user forbidden
        stranger = User.objects.create_user(
            email="stranger@waseda.jp",
            password="pass-12345",
            username="strangerx",
            is_active=True,
        )
        forbidden = self.client.post(
            "/api/v1/native/auth/switch-profile/",
            **_json({"user_id": stranger.pk}),
            HTTP_AUTHORIZATION=f"Bearer {body['access_token']}",
        )
        self.assertEqual(forbidden.status_code, 403)


@override_settings(**NATIVE_SETTINGS)
class NativeBearerTimelineTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = Client(REMOTE_ADDR="198.51.100.41")
        self.user = User.objects.create_user(
            email="tl-native@waseda.jp",
            password="pass-12345",
            username="tlnative",
            is_active=True,
        )
        self.other = User.objects.create_user(
            email="tl-other@waseda.jp",
            password="pass-12345",
            username="tlother",
            is_active=True,
        )
        self.post = TimelinePost.objects.create(
            author=self.user, body="native bearer hello"
        )
        self.other_post = TimelinePost.objects.create(
            author=self.other, body="other user post"
        )
        login = self.client.post(
            "/api/v1/native/auth/login/",
            **_json({"email": "tl-native@waseda.jp", "password": "pass-12345"}),
        )
        self.tokens = login.json()

    def tearDown(self):
        cache.clear()

    def test_timeline_list_with_bearer(self):
        res = self.client.get(
            "/api/v1/timeline/",
            HTTP_AUTHORIZATION=f"Bearer {self.tokens['access_token']}",
        )
        self.assertEqual(res.status_code, 200)
        bodies = [p.get("body") for p in res.json().get("posts", [])]
        self.assertIn("native bearer hello", bodies)

    def test_timeline_like_with_bearer_no_csrf_cookie(self):
        # Cookie-less client: CSRF must be skipped for Bearer.
        c = Client(REMOTE_ADDR="198.51.100.42")
        res = c.post(
            f"/api/v1/timeline/{self.other_post.pk}/like/",
            HTTP_AUTHORIZATION=f"Bearer {self.tokens['access_token']}",
            content_type="application/json",
            data="{}",
        )
        self.assertEqual(res.status_code, 200)
        self.assertTrue(res.json().get("ok", True) or "liked" in res.json())

    def test_invalid_bearer_rejected(self):
        res = self.client.get(
            "/api/v1/timeline/",
            HTTP_AUTHORIZATION="Bearer totally-invalid",
        )
        self.assertEqual(res.status_code, 401)
        self.assertEqual(res.json()["error"], "invalid_token")

    def test_cannot_delete_others_post_with_bearer(self):
        res = self.client.delete(
            f"/api/v1/timeline/{self.other_post.pk}/",
            HTTP_AUTHORIZATION=f"Bearer {self.tokens['access_token']}",
        )
        self.assertIn(res.status_code, (403, 404))

    def test_spa_session_timeline_still_works_without_bearer(self):
        spa = Client(REMOTE_ADDR="198.51.100.43")
        login = spa.post(
            "/api/v1/auth/login/",
            **_json({"email": "tl-native@waseda.jp", "password": "pass-12345"}),
        )
        self.assertEqual(login.status_code, 200)
        # CSRF for session mutation
        spa.get("/api/v1/auth/csrf/")
        csrf = spa.cookies.get("csrftoken")
        self.assertIsNotNone(csrf)
        res = spa.get("/api/v1/timeline/")
        self.assertEqual(res.status_code, 200)
        like = spa.post(
            f"/api/v1/timeline/{self.other_post.pk}/like/",
            content_type="application/json",
            data="{}",
            HTTP_X_CSRFTOKEN=csrf.value,
        )
        self.assertEqual(like.status_code, 200)

    def test_session_post_without_csrf_still_fails(self):
        spa = Client(REMOTE_ADDR="198.51.100.44", enforce_csrf_checks=True)
        spa.post(
            "/api/v1/auth/login/",
            **_json({"email": "tl-native@waseda.jp", "password": "pass-12345"}),
        )
        # Ensure CSRF cookie exists but omit header → should fail
        spa.get("/api/v1/auth/csrf/")
        res = spa.post(
            f"/api/v1/timeline/{self.other_post.pk}/like/",
            content_type="application/json",
            data="{}",
        )
        self.assertEqual(res.status_code, 403)
        self.assertEqual(res.json()["error"], "csrf_failed")

    def test_fake_bearer_does_not_skip_csrf_for_session_client(self):
        """Critical: junk Authorization must not disable CSRF when session cookie exists."""
        spa = Client(REMOTE_ADDR="198.51.100.45", enforce_csrf_checks=True)
        spa.get("/api/v1/auth/csrf/")
        csrf = spa.cookies.get("csrftoken")
        self.assertIsNotNone(csrf)
        login = spa.post(
            "/api/v1/auth/login/",
            data=json.dumps(
                {"email": "tl-native@waseda.jp", "password": "pass-12345"}
            ),
            content_type="application/json",
            HTTP_X_CSRFTOKEN=csrf.value,
        )
        self.assertEqual(login.status_code, 200)
        # Rotate cookie may refresh csrftoken
        spa.get("/api/v1/auth/csrf/")
        csrf = spa.cookies.get("csrftoken")
        res = spa.post(
            f"/api/v1/timeline/{self.other_post.pk}/like/",
            content_type="application/json",
            data="{}",
            HTTP_AUTHORIZATION="Bearer totally-invalid",
        )
        self.assertEqual(res.status_code, 403)
        self.assertEqual(res.json()["error"], "csrf_failed")


@override_settings(**NATIVE_SETTINGS)
class MigrationGraphSmokeTests(TestCase):
    def test_native_refresh_table_exists(self):
        # Applied via test runner migrations (0082_native_refresh_token only).
        self.assertEqual(NativeRefreshToken.objects.count(), 0)
