"""Safety tests for send_dev_push_probe (isolated DEBUG only)."""

from __future__ import annotations

from io import StringIO
from unittest import mock

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import SimpleTestCase, TestCase, override_settings

from app.models import DevicePushToken


User = get_user_model()


@override_settings(DEBUG=True)
class SendDevPushProbeSafetyTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            username="demo",
            email="demo@waseda.jp",
            password="x",
        )

    def test_dry_run_does_not_call_deliver(self):
        DevicePushToken.objects.create(
            user=self.user,
            token="fcm-probe-token-aaaaaaaaaaaaaaaa",
            platform=DevicePushToken.Platform.IOS,
        )
        out = StringIO()
        with mock.patch(
            "app.management.commands.send_dev_push_probe.deliver_push_to_user"
        ) as deliver:
            call_command("send_dev_push_probe", email="demo@waseda.jp", stdout=out)
            deliver.assert_not_called()
        self.assertIn("DRY_RUN", out.getvalue())

    def test_refuses_non_allowlisted_email(self):
        other = User.objects.create_user(
            username="other",
            email="other@waseda.jp",
            password="x",
        )
        DevicePushToken.objects.create(
            user=other,
            token="fcm-other-token-bbbbbbbbbbbbbbbb",
            platform=DevicePushToken.Platform.IOS,
        )
        with self.assertRaises(CommandError) as ctx:
            call_command("send_dev_push_probe", email="other@waseda.jp")
        self.assertIn("allowlist", str(ctx.exception).lower())

    @override_settings(DEBUG=False)
    def test_refuses_when_not_debug(self):
        with self.assertRaises(CommandError) as ctx:
            call_command("send_dev_push_probe", email="demo@waseda.jp")
        self.assertIn("DJANGO_DEBUG", str(ctx.exception))


class SendDevPushProbeEnvRefuseTests(SimpleTestCase):
    @override_settings(DEBUG=True)
    def test_refuses_database_url(self):
        with mock.patch.dict(
            "os.environ",
            {"DATABASE_URL": "postgres://example", "WASE_ALLOW_DATABASE_URL": ""},
            clear=False,
        ):
            # Clear allow override if present
            import os

            os.environ.pop("WASE_ALLOW_DATABASE_URL", None)
            with self.assertRaises(CommandError) as ctx:
                call_command("send_dev_push_probe", email="demo@waseda.jp")
            self.assertIn("DATABASE_URL", str(ctx.exception))
