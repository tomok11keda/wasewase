"""Unit tests for isolated sqlite allowlist used by send_dev_push_probe."""

from __future__ import annotations

import tempfile
from pathlib import Path
from unittest import mock

from django.test import SimpleTestCase, override_settings

from app.dev_push_safety import (
    DevPushSafetyError,
    _sqlite_path_from_database_url,
    assert_isolated_dev_push_context,
)


class SqliteUrlParseTests(SimpleTestCase):
    def test_rejects_postgres(self):
        with self.assertRaises(DevPushSafetyError) as ctx:
            _sqlite_path_from_database_url("postgres://user:pass@host/db")
        self.assertIn("postgres", str(ctx.exception).lower())

    def test_rejects_memory(self):
        with self.assertRaises(DevPushSafetyError):
            _sqlite_path_from_database_url("sqlite:///:memory:")

    def test_parses_absolute_sqlite(self):
        path = _sqlite_path_from_database_url(
            "sqlite:////tmp/.data/iphone-dev.sqlite3"
        )
        self.assertEqual(path, Path("/tmp/.data/iphone-dev.sqlite3"))


class IsolatedDevPushContextTests(SimpleTestCase):
    def _data_db(self, tmp: Path, name: str = "iphone-dev.sqlite3") -> Path:
        data = tmp / ".data"
        data.mkdir(parents=True, exist_ok=True)
        db = data / name
        db.write_bytes(b"")
        return db

    @override_settings(DEBUG=True)
    def test_allows_database_path_iphone_dev(self):
        with tempfile.TemporaryDirectory() as tmp:
            db = self._data_db(Path(tmp))
            with mock.patch.dict(
                "os.environ",
                {"DATABASE_URL": "", "RENDER_EXTERNAL_HOSTNAME": ""},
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
                    info = assert_isolated_dev_push_context()
                    self.assertEqual(info.basename, "iphone-dev.sqlite3")
                    self.assertFalse(info.database_url_set)

    @override_settings(DEBUG=True)
    def test_allows_sqlite_database_url(self):
        with tempfile.TemporaryDirectory() as tmp:
            db = self._data_db(Path(tmp))
            url = f"sqlite:///{db}"
            with mock.patch.dict(
                "os.environ",
                {"DATABASE_URL": url, "RENDER_EXTERNAL_HOSTNAME": ""},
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
                    info = assert_isolated_dev_push_context()
                    self.assertTrue(info.database_url_set)
                    self.assertEqual(info.path, db.resolve())

    @override_settings(DEBUG=True)
    def test_refuses_postgres_engine_even_if_url_allow_flag(self):
        with mock.patch.dict(
            "os.environ",
            {
                "DATABASE_URL": "postgres://example/db",
                "WASE_ALLOW_DATABASE_URL": "1",
                "RENDER_EXTERNAL_HOSTNAME": "",
            },
            clear=False,
        ):
            with override_settings(
                DATABASES={
                    "default": {
                        "ENGINE": "django.db.backends.postgresql",
                        "NAME": "prod",
                    }
                }
            ):
                with self.assertRaises(DevPushSafetyError) as ctx:
                    assert_isolated_dev_push_context()
                self.assertIn("sqlite", str(ctx.exception).lower())

    @override_settings(DEBUG=True)
    def test_refuses_unknown_sqlite_basename(self):
        with tempfile.TemporaryDirectory() as tmp:
            data = Path(tmp) / ".data"
            data.mkdir()
            db = data / "random.sqlite3"
            db.write_bytes(b"")
            with mock.patch.dict(
                "os.environ",
                {"DATABASE_URL": "", "RENDER_EXTERNAL_HOSTNAME": ""},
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
                    with self.assertRaises(DevPushSafetyError) as ctx:
                        assert_isolated_dev_push_context()
                    self.assertIn("basename", str(ctx.exception).lower())

    @override_settings(DEBUG=True)
    def test_refuses_sqlite_outside_data_dir(self):
        with tempfile.TemporaryDirectory() as tmp:
            db = Path(tmp) / "iphone-dev.sqlite3"
            db.write_bytes(b"")
            with mock.patch.dict(
                "os.environ",
                {"DATABASE_URL": "", "RENDER_EXTERNAL_HOSTNAME": ""},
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
                    with self.assertRaises(DevPushSafetyError) as ctx:
                        assert_isolated_dev_push_context()
                    self.assertIn(".data", str(ctx.exception))

    @override_settings(DEBUG=False)
    def test_refuses_when_not_debug(self):
        with tempfile.TemporaryDirectory() as tmp:
            db = self._data_db(Path(tmp))
            with mock.patch.dict(
                "os.environ",
                {"DATABASE_URL": "", "RENDER_EXTERNAL_HOSTNAME": ""},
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
                    with self.assertRaises(DevPushSafetyError) as ctx:
                        assert_isolated_dev_push_context()
                    self.assertIn("DJANGO_DEBUG", str(ctx.exception))

    @override_settings(DEBUG=True)
    def test_refuses_render_hostname(self):
        with tempfile.TemporaryDirectory() as tmp:
            db = self._data_db(Path(tmp))
            with mock.patch.dict(
                "os.environ",
                {
                    "DATABASE_URL": "",
                    "RENDER_EXTERNAL_HOSTNAME": "wasewase.onrender.com",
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
                    with self.assertRaises(DevPushSafetyError) as ctx:
                        assert_isolated_dev_push_context()
                    self.assertIn("RENDER_EXTERNAL_HOSTNAME", str(ctx.exception))

    @override_settings(DEBUG=True)
    def test_refuses_mismatched_url_and_settings_name(self):
        with tempfile.TemporaryDirectory() as tmp:
            db_a = self._data_db(Path(tmp), "iphone-dev.sqlite3")
            db_b = self._data_db(Path(tmp), "iphone-dev-other.sqlite3")
            url = f"sqlite:///{db_a}"
            with mock.patch.dict(
                "os.environ",
                {"DATABASE_URL": url, "RENDER_EXTERNAL_HOSTNAME": ""},
                clear=False,
            ):
                with override_settings(
                    DATABASES={
                        "default": {
                            "ENGINE": "django.db.backends.sqlite3",
                            "NAME": str(db_b),
                        }
                    }
                ):
                    with self.assertRaises(DevPushSafetyError) as ctx:
                        assert_isolated_dev_push_context()
                    self.assertIn("does not match", str(ctx.exception))
