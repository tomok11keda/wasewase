"""Shared safety gates for isolated-dev Push probe / doctor tooling.

Allows only DEBUG + SQLite files under ``.data/iphone-dev*.sqlite3``.
PostgreSQL, Render, production hosts, and unknown sqlite paths are refused.
"""

from __future__ import annotations

import os
import re
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import unquote, urlparse

from django.conf import settings

# Basename must look like disposable iPhone-dev DBs prepared by our scripts.
_IPHONE_DEV_SQLITE_RE = re.compile(r"^iphone-dev(?:[-_.].+)?\.sqlite3$")
_BLOCKED_PATH_MARKERS = ("onrender", "wasewase.com", "/var/data", "render.com")
_SQLITE_ENGINES = (
    "django.db.backends.sqlite3",
    "django.db.backends.sqlite",
)


class DevPushSafetyError(RuntimeError):
    """Raised when the current process is not a safe isolated push-dev DB."""


@dataclass(frozen=True)
class IsolatedDevDbInfo:
    engine: str
    path: Path
    database_url_set: bool
    basename: str


def _sqlite_path_from_database_url(db_url: str) -> Path:
    raw = (db_url or "").strip()
    if not raw:
        raise DevPushSafetyError("REFUSING: empty DATABASE_URL")
    parsed = urlparse(raw)
    scheme = (parsed.scheme or "").lower()
    if scheme in ("postgres", "postgresql", "postgis", "mysql", "mysql2"):
        raise DevPushSafetyError(
            f"REFUSING: DATABASE_URL scheme={scheme!r} is not isolated sqlite"
        )
    if scheme not in ("sqlite", "sqlite3"):
        raise DevPushSafetyError(
            f"REFUSING: DATABASE_URL scheme={scheme!r} not allowed for probes"
        )
    # sqlite:////abs/path → path="//abs/path"; sqlite:///rel → "/rel"
    path_part = unquote(parsed.path or "")
    if path_part in ("", ":memory:", "/:memory:"):
        raise DevPushSafetyError("REFUSING: in-memory sqlite is not allowed")
    # Four-slash absolute form: urlparse gives path starting with //
    if path_part.startswith("//"):
        path_part = path_part[1:]
    return Path(path_part).expanduser()


def _assert_allowed_iphone_dev_sqlite(path: Path) -> Path:
    try:
        resolved = path.expanduser().resolve(strict=False)
    except OSError as exc:
        raise DevPushSafetyError(f"REFUSING: cannot resolve sqlite path ({exc})") from exc

    lowered = str(resolved).lower()
    for marker in _BLOCKED_PATH_MARKERS:
        if marker in lowered:
            raise DevPushSafetyError(
                f"REFUSING: suspicious sqlite path marker {marker!r}"
            )

    if resolved.parent.name != ".data":
        raise DevPushSafetyError(
            "REFUSING: sqlite must live under a `.data/` directory "
            f"(got parent={resolved.parent.name!r})"
        )
    if not _IPHONE_DEV_SQLITE_RE.match(resolved.name):
        raise DevPushSafetyError(
            "REFUSING: sqlite basename must match iphone-dev*.sqlite3 "
            f"(got {resolved.name!r})"
        )
    return resolved


def assert_isolated_dev_push_context() -> IsolatedDevDbInfo:
    """Validate DEBUG + isolated iphone-dev SQLite; raise DevPushSafetyError otherwise."""
    if not settings.DEBUG:
        raise DevPushSafetyError(
            "REFUSING: DJANGO_DEBUG must be on for send_dev_push_probe"
        )

    if (os.environ.get("RENDER_EXTERNAL_HOSTNAME") or "").strip():
        raise DevPushSafetyError("REFUSING: RENDER_EXTERNAL_HOSTNAME is set")

    engine = str(settings.DATABASES.get("default", {}).get("ENGINE") or "")
    if engine not in _SQLITE_ENGINES:
        raise DevPushSafetyError(
            f"REFUSING: DATABASE ENGINE={engine!r} is not sqlite "
            "(PostgreSQL / other engines blocked)"
        )

    db_url = (os.environ.get("DATABASE_URL") or "").strip()
    name = settings.DATABASES.get("default", {}).get("NAME")
    if db_url:
        url_path = _sqlite_path_from_database_url(db_url)
        settings_path = Path(str(name)).expanduser() if name not in (None, "") else None
        resolved = _assert_allowed_iphone_dev_sqlite(url_path)
        if settings_path is not None:
            settings_resolved = _assert_allowed_iphone_dev_sqlite(settings_path)
            if settings_resolved != resolved:
                raise DevPushSafetyError(
                    "REFUSING: DATABASE_URL path does not match Django DATABASES NAME"
                )
    else:
        if name in (None, ""):
            raise DevPushSafetyError("REFUSING: sqlite DATABASE NAME is empty")
        resolved = _assert_allowed_iphone_dev_sqlite(Path(str(name)))

    return IsolatedDevDbInfo(
        engine=engine,
        path=resolved,
        database_url_set=bool(db_url),
        basename=resolved.name,
    )
