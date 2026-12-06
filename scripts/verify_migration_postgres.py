#!/usr/bin/env python3
"""Isolated PostgreSQL migration verification (never production / Render).

Requires:
  DATABASE_URL pointing at a disposable Postgres (CI service or local docker).
  WASE_ALLOW_DATABASE_URL=1

Refuses hostnames that look like Render / production.

Checks:
  1) Fresh empty DB → migrate to tip leaf (0086)
  2) Main-like (through 0080) → upgrade through tip
  3) Record applied 008x set, timing, and index/constraint notes

Exit codes:
  0 success
  2 migrate failure
  3 refused / misconfigured environment
"""

from __future__ import annotations

import os
import subprocess
import sys
import time
from pathlib import Path
from urllib.parse import urlparse


FORBIDDEN_HOST_FRAGMENTS = (
    "render.com",
    "amazonaws.com",
    "neon.tech",
    "supabase.co",
    "railway.app",
    "elephant.sql",
    "prod",
)


def refuse_url(url: str) -> str | None:
    raw = (url or "").strip()
    if not raw:
        return "DATABASE_URL is empty"
    parsed = urlparse(raw)
    if parsed.scheme not in ("postgres", "postgresql"):
        return f"refusing non-postgres scheme: {parsed.scheme!r}"
    host = (parsed.hostname or "").lower()
    if not host:
        return "refusing URL without hostname"
    for frag in FORBIDDEN_HOST_FRAGMENTS:
        if frag in host:
            return f"refusing production-like host fragment {frag!r} in {host!r}"
    # CI postgres service / local loopback / compose service names only.
    allowed = {
        "localhost",
        "127.0.0.1",
        "::1",
        "postgres",
        "db",
        "postgresql",
    }
    if host not in allowed and not host.endswith(".local"):
        return (
            f"refusing host {host!r}; allowlist is "
            f"{sorted(allowed)} (+ *.local). Set a disposable CI/local DB."
        )
    return None


def run(cmd: list[str], cwd: str, env: dict) -> subprocess.CompletedProcess:
    return subprocess.run(
        cmd, cwd=cwd, env=env, text=True, capture_output=True, check=False
    )


def main() -> int:
    root = Path(__file__).resolve().parents[1]
    if os.environ.get("WASE_ALLOW_DATABASE_URL") != "1":
        print("REFUSED: set WASE_ALLOW_DATABASE_URL=1 for intentional disposable PG")
        return 3
    url = os.environ.get("DATABASE_URL", "")
    reason = refuse_url(url)
    if reason:
        print(f"REFUSED: {reason}")
        return 3

    env = os.environ.copy()
    env["DJANGO_SETTINGS_MODULE"] = "wasewase.settings"
    env["PYTHONPATH"] = str(root)
    env.setdefault("WASE_NATIVE_JWT_AUTH_ENABLED", "0")
    env.setdefault("WASE_SPONSOR_ADS_ENABLED", "0")
    env.setdefault("WASE_OFFICIAL_CLASS_STUDENT_UI", "0")
    env.setdefault("DJANGO_DEBUG", "1")
    # Force DATABASE_URL path; never fall back to a stale sqlite file.
    env.pop("DATABASE_PATH", None)
    env.pop("WASE_TEST_SQLITE", None)

    tip = "0086_alter_user_options"
    parsed = urlparse(url)
    print(
        f"PG_TARGET host={parsed.hostname!r} db={parsed.path!r} "
        f"(user/password redacted)"
    )

    print("=== PG 1) Fresh migrate → tip ===")
    t0 = time.perf_counter()
    fresh = f"""
import os, django, time
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'wasewase.settings')
django.setup()
from django.conf import settings
from django.db import connection
from django.core.management import call_command
from django.db.migrations.recorder import MigrationRecorder
from django.db.migrations.loader import MigrationLoader
assert settings.DATABASES['default']['ENGINE'].endswith('postgresql')
# Wipe public schema for disposable CI DB only.
with connection.cursor() as c:
    c.execute('DROP SCHEMA public CASCADE')
    c.execute('CREATE SCHEMA public')
    c.execute('GRANT ALL ON SCHEMA public TO public')
t0 = time.perf_counter()
call_command('migrate', verbosity=1, interactive=False)
elapsed = time.perf_counter() - t0
recorder = MigrationRecorder(connection)
applied = sorted(
    n for a, n in recorder.applied_migrations() if a == 'app' and n.startswith('008')
)
print('APPLIED_008x', applied)
assert '{tip}' in applied
assert '0081_sponsored_ad' in applied
assert '0082_native_refresh_token' in applied
assert '0085_official_class_search_indexes' in applied
loader = MigrationLoader(connection, ignore_no_migrations=False)
leaves = [n for n in loader.graph.leaf_nodes() if n[0] == 'app']
print('APP_LEAVES', leaves)
assert leaves == [('app', '{tip}')]
# Index / constraint inventory for SponsoredAd + OfficialClass + JWT
with connection.cursor() as c:
    c.execute('''
        SELECT tablename, indexname FROM pg_indexes
        WHERE schemaname = 'public'
          AND tablename IN (
            'app_sponsoredad', 'app_sponsoredadplacement',
            'app_nativerefreshtoken',
            'app_officialclass', 'app_officialmeeting',
            'app_offeringofficiallink',
            'app_officialclassimportbatch', 'app_officialclassimportrow'
          )
        ORDER BY 1, 2
    ''')
    rows = c.fetchall()
print('KEY_INDEX_COUNT', len(rows))
for r in rows:
    print('IDX', r[0], r[1])
with connection.cursor() as c:
    c.execute('''
        SELECT conrelid::regclass::text, conname, contype
        FROM pg_constraint
        WHERE conrelid::regclass::text LIKE 'app_official%%'
           OR conrelid::regclass::text LIKE 'app_sponsored%%'
           OR conrelid::regclass::text LIKE 'app_nativerefresh%%'
        ORDER BY 1, 2
    ''')
    cons = c.fetchall()
print('KEY_CONSTRAINT_COUNT', len(cons))
for r in cons:
    print('CON', r[0], r[1], r[2])
print(f'FRESH_OK elapsed_s={{elapsed:.3f}}')
print(
    'LOCK_NOTE: Django CreateModel/AddIndex on empty DB takes ACCESS EXCLUSIVE '
    'briefly per table; no CONCURRENTLY. 0086 AlterModelOptions emits no SQL. '
    'Production cutover still needs a staging snapshot dry-run under load.'
)
"""
    proc = run([sys.executable, "-c", fresh], cwd=str(root), env=env)
    sys.stdout.write(proc.stdout)
    if proc.stderr:
        sys.stderr.write(proc.stderr)
    if proc.returncode != 0:
        print("FRESH_FAIL")
        return 2
    print(f"WALL_FRESH_s={time.perf_counter() - t0:.3f}")

    print("=== PG 2) Upgrade 0080 → tip ===")
    t1 = time.perf_counter()
    upgrade = f"""
import os, django, time
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'wasewase.settings')
django.setup()
from django.db import connection
from django.core.management import call_command
from django.db.migrations.recorder import MigrationRecorder
with connection.cursor() as c:
    c.execute('DROP SCHEMA public CASCADE')
    c.execute('CREATE SCHEMA public')
    c.execute('GRANT ALL ON SCHEMA public TO public')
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
t0 = time.perf_counter()
call_command('migrate', verbosity=1, interactive=False)
elapsed = time.perf_counter() - t0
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
assert '{tip}' in applied_b
print(f'UPGRADE_OK elapsed_s={{elapsed:.3f}}')
print(
    'LOCK_NOTE_UPGRADE: 0081–0085 CreateModel/AddIndex on near-empty schema; '
    'RenameIndex was intentionally avoided (ORM name= pins). '
    'ACCESS EXCLUSIVE during CREATE INDEX on empty tables is low risk; '
    'large prod tables would need separate review (not applicable to new tables).'
)
"""
    proc = run([sys.executable, "-c", upgrade], cwd=str(root), env=env)
    sys.stdout.write(proc.stdout)
    if proc.stderr:
        sys.stderr.write(proc.stderr)
    if proc.returncode != 0:
        print("UPGRADE_FAIL")
        return 2
    print(f"WALL_UPGRADE_s={time.perf_counter() - t1:.3f}")
    print("OVERALL_OK_POSTGRES")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
