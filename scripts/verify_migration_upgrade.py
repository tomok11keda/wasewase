#!/usr/bin/env python3
"""Disposable SQLite migration upgrade + model/migration drift checks.

Never points at production / Render / shared DBs.
Does not rewrite migration files.

Checks:
  1) Fresh empty DB → migrate to tip leaf 0085
  2) Main-like DB (through 0080) → upgrade apply 0081–0085
  3) makemigrations --check --dry-run (model ↔ migration drift)

Exit 0 only if (1) and (2) succeed. Drift check is reported separately:
  - exit 0 with WARN_MAKE_MIGRATIONS_DRIFT if migrate paths OK but models drift
  - exit 2 if migrate paths fail
  - exit 0 with MAKE_MIGRATIONS_OK if no drift

PostgreSQL-specific validation is out of scope for this script (see stdout notes).
"""

from __future__ import annotations

import os
import subprocess
import sys
import tempfile
from pathlib import Path


def run(cmd: list[str], cwd: str, env: dict) -> subprocess.CompletedProcess:
    return subprocess.run(
        cmd,
        cwd=cwd,
        env=env,
        text=True,
        capture_output=True,
        check=False,
    )


def base_env(root: Path) -> dict:
    env = os.environ.copy()
    env["DJANGO_SETTINGS_MODULE"] = "wasewase.settings"
    env["PYTHONPATH"] = str(root)
    env.setdefault("WASE_NATIVE_JWT_AUTH_ENABLED", "0")
    env.setdefault("DJANGO_DEBUG", "1")
    # Refuse accidental prod / stale local DB paths (DATABASE_PATH wins over WASE_TEST_SQLITE).
    for k in (
        "DATABASE_URL",
        "DATABASE_PATH",
        "RENDER_EXTERNAL_URL",
        "PROD_DATABASE_URL",
    ):
        env.pop(k, None)
    return env


def django_preamble(db: Path) -> str:
    return f"""
import os, django
os.environ['WASE_TEST_SQLITE'] = r'{db}'
os.environ.pop('DATABASE_PATH', None)
os.environ.pop('DATABASE_URL', None)
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'wasewase.settings')
django.setup()
from django.conf import settings
from django.db import connection
assert str(settings.DATABASES['default']['NAME']) == r'{db}', settings.DATABASES['default']['NAME']
connection.close()
"""


def main() -> int:
    root = Path(__file__).resolve().parents[1]
    env = base_env(root)
    migrate_ok = True
    drift = False

    print("=== 1) Fresh DB → 0085 ===")
    with tempfile.TemporaryDirectory(prefix="wase-mig-fresh-") as tmp:
        db = Path(tmp) / "fresh.sqlite3"
        env["WASE_TEST_SQLITE"] = str(db)
        setup = (
            django_preamble(db)
            + """
from django.core.management import call_command
from django.db.migrations.recorder import MigrationRecorder
from django.db.migrations.loader import MigrationLoader
call_command('migrate', verbosity=1, interactive=False)
recorder = MigrationRecorder(connection)
applied = sorted(
    n for a, n in recorder.applied_migrations() if a == 'app' and n.startswith('008')
)
print('APPLIED_008x', applied)
assert '0085_official_class_search_indexes' in applied
assert '0081_sponsored_ad' in applied
assert '0082_native_refresh_token' in applied
loader = MigrationLoader(connection, ignore_no_migrations=False)
leaves = [n for n in loader.graph.leaf_nodes() if n[0]=='app']
print('APP_LEAVES', leaves)
assert leaves == [('app', '0085_official_class_search_indexes')]
print('FRESH_OK')
"""
        )
        proc = run([sys.executable, "-c", setup], cwd=str(root), env=env)
        sys.stdout.write(proc.stdout)
        if proc.stderr:
            sys.stderr.write(proc.stderr)
        if proc.returncode != 0:
            print("FRESH_FAIL")
            migrate_ok = False

    print("=== 2) Upgrade 0080 → 0085 ===")
    with tempfile.TemporaryDirectory(prefix="wase-mig-up-") as tmp:
        db = Path(tmp) / "upgrade.sqlite3"
        env["WASE_TEST_SQLITE"] = str(db)
        setup = (
            django_preamble(db)
            + """
from django.core.management import call_command
from django.db.migrations.recorder import MigrationRecorder
# Stage A: main-like leaf
call_command(
    'migrate', 'app', '0080_pushcampaign_timeline_post',
    verbosity=1, interactive=False,
)
recorder = MigrationRecorder(connection)
applied_a = sorted(
    n for a, n in recorder.applied_migrations() if a == 'app' and n.startswith('008')
)
print('STAGE_A_APPLIED_008x', applied_a)
assert applied_a == ['0080_pushcampaign_timeline_post']
# Stage B: forward to tip
call_command('migrate', verbosity=1, interactive=False)
recorder = MigrationRecorder(connection)
applied_b = sorted(
    n for a, n in recorder.applied_migrations() if a == 'app' and n.startswith('008')
)
print('STAGE_B_APPLIED_008x', applied_b)
assert '0081_sponsored_ad' in applied_b
assert '0082_native_refresh_token' in applied_b
assert '0083_official_course_master' in applied_b
assert '0084_official_class_import_history' in applied_b
assert '0085_official_class_search_indexes' in applied_b
print('UPGRADE_OK')
"""
        )
        proc = run([sys.executable, "-c", setup], cwd=str(root), env=env)
        sys.stdout.write(proc.stdout)
        if proc.stderr:
            sys.stderr.write(proc.stderr)
        if proc.returncode != 0:
            print("UPGRADE_FAIL")
            migrate_ok = False

    print("=== 3) makemigrations --check --dry-run ===")
    with tempfile.TemporaryDirectory(prefix="wase-mig-check-") as tmp:
        db = Path(tmp) / "check.sqlite3"
        env["WASE_TEST_SQLITE"] = str(db)
        prep = (
            django_preamble(db)
            + """
from django.core.management import call_command
call_command('migrate', verbosity=0, interactive=False)
print('MAKE_MIGRATIONS_PREP_OK')
"""
        )
        prep_proc = run([sys.executable, "-c", prep], cwd=str(root), env=env)
        sys.stdout.write(prep_proc.stdout)
        if prep_proc.returncode != 0:
            sys.stderr.write(prep_proc.stderr)
            print("MAKE_MIGRATIONS_PREP_FAIL")
            migrate_ok = False
        else:
            check = run(
                [
                    sys.executable,
                    "manage.py",
                    "makemigrations",
                    "--check",
                    "--dry-run",
                    "app",
                ],
                cwd=str(root),
                env=env,
            )
            sys.stdout.write(check.stdout)
            if check.stderr:
                sys.stderr.write(check.stderr)
            if check.returncode != 0:
                drift = True
                print("WARN_MAKE_MIGRATIONS_DRIFT")
                print(
                    "NOTE: Tip carries CreateModel for SponsoredAd/OfficialClass "
                    "without matching ORM classes in app/models.py "
                    "(JWT NativeRefreshToken model exists). "
                    "Do NOT rewrite existing migration files to 'fix' this; "
                    "land product models via ordered #8/#4 PRs."
                )
            else:
                print("MAKE_MIGRATIONS_OK")

    print("=== Scope notes (SQLite vs PostgreSQL) ===")
    print(
        "SQLITE_COVERED: linear DAG load, CreateModel/AddIndex/FK apply, "
        "fresh migrate, 0080→0085 upgrade, makemigrations drift detection."
    )
    print(
        "POSTGRES_STILL_NEEDED: concurrent index build behavior, production "
        "collations/encoding, ImageField/storage backends against real MEDIA, "
        "lock/timeout under load, any future Gin/Trigram/RunSQL ops (0081–0085 "
        "currently use portable models.Index only), and staging migrate dry-run "
        "on a snapshot — not attempted here (no prod/Render connection)."
    )
    print(
        "NOTE_ENV: scripts clear DATABASE_PATH/DATABASE_URL so a stale "
        "iphone-dev.sqlite3 (0082 without 0081) cannot poison disposable runs."
    )

    if not migrate_ok:
        print("OVERALL_FAIL_MIGRATE")
        return 2
    if drift:
        print("OVERALL_OK_MIGRATE_WITH_MODEL_DRIFT")
        return 0
    print("OVERALL_OK")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
