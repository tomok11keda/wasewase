"""Safety tests for send_dev_push_probe (isolated DEBUG only)."""

from __future__ import annotations

from io import StringIO
from pathlib import Path
from unittest import mock

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import SimpleTestCase, TestCase, override_settings

from app.dev_push_safety import IsolatedDevDbInfo
from app.models import DevicePushToken


User = get_user_model()


def _ok_db_info(**kwargs) -> IsolatedDevDbInfo:
    base = {
        "engine": "django.db.backends.sqlite3",
        "path": Path("/tmp/.data/iphone-dev.sqlite3"),
        "database_url_set": False,
        "basename": "iphone-dev.sqlite3",
    }
    base.update(kwargs)
    return IsolatedDevDbInfo(**base)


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
            "app.management.commands.send_dev_push_probe.assert_isolated_dev_push_context",
            return_value=_ok_db_info(),
        ), mock.patch(
            "app.management.commands.send_dev_push_probe.deliver_push_to_user"
        ) as deliver:
            call_command("send_dev_push_probe", email="demo@waseda.jp", stdout=out)
            deliver.assert_not_called()
        self.assertIn("DRY_RUN", out.getvalue())
        self.assertIn("ISOLATED_SQLITE=iphone-dev.sqlite3", out.getvalue())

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
        with mock.patch(
            "app.management.commands.send_dev_push_probe.assert_isolated_dev_push_context",
            return_value=_ok_db_info(),
        ):
            with self.assertRaises(CommandError) as ctx:
                call_command("send_dev_push_probe", email="other@waseda.jp")
        self.assertIn("allowlist", str(ctx.exception).lower())

    @override_settings(DEBUG=False)
    def test_refuses_when_not_debug(self):
        # DEBUG=False is enforced inside assert_isolated_dev_push_context.
        with self.assertRaises(CommandError) as ctx:
            call_command("send_dev_push_probe", email="demo@waseda.jp")
        self.assertIn("DJANGO_DEBUG", str(ctx.exception))


class SendDevPushProbeEnvRefuseTests(SimpleTestCase):
    @override_settings(DEBUG=True)
    def test_refuses_postgres_database_url(self):
        import os

        with mock.patch.dict(
            "os.environ",
            {
                "DATABASE_URL": "postgres://example/db",
                "RENDER_EXTERNAL_HOSTNAME": "",
            },
            clear=False,
        ):
            os.environ.pop("WASE_ALLOW_DATABASE_URL", None)
            with override_settings(
                DATABASES={
                    "default": {
                        "ENGINE": "django.db.backends.postgresql",
                        "NAME": "prod",
                    }
                }
            ):
                with self.assertRaises(CommandError) as ctx:
                    call_command("send_dev_push_probe", email="demo@waseda.jp")
                msg = str(ctx.exception).lower()
                self.assertTrue(
                    "postgres" in msg or "sqlite" in msg,
                    msg,
                )

    @override_settings(DEBUG=True)
    def test_allows_sqlite_database_url_for_isolated_db(self):
        """Regression: Mac may set DATABASE_URL=sqlite:///<repo>/.data/iphone-dev.sqlite3."""
        import tempfile

        with tempfile.TemporaryDirectory() as tmp:
            data = Path(tmp) / ".data"
            data.mkdir()
            db = data / "iphone-dev.sqlite3"
            db.write_bytes(b"")
            url = f"sqlite:///{db}"
            with mock.patch.dict(
                "os.environ",
                {
                    "DATABASE_URL": url,
                    "RENDER_EXTERNAL_HOSTNAME": "",
                },
                clear=False,
            ):
                with override_settings(
                    DATABASES={
                        "default": {
                            "ENGINE": "django.db.backends.sqlite3",
                            "NAME": str(db),
                        }
                    }
                ):
                    # Avoid real DB queries in SimpleTestCase; safety must pass first.
                    mock_user_model = mock.MagicMock()
                    mock_user_model.DoesNotExist = User.DoesNotExist
                    mock_user_model.objects.get.side_effect = User.DoesNotExist()
                    with mock.patch(
                        "app.management.commands.send_dev_push_probe.get_user_model",
                        return_value=mock_user_model,
                    ):
                        with self.assertRaises(CommandError) as ctx:
                            call_command(
                                "send_dev_push_probe", email="demo@waseda.jp"
                            )
                    self.assertNotIn("DATABASE_URL is set", str(ctx.exception))
                    self.assertIn("User not found", str(ctx.exception))
