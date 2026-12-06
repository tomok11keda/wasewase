#!/usr/bin/env python3
"""Disposable-DB migration DAG checks for Phase 6 linearized main candidate.

Does not touch production. Prints leaf nodes and conflict notes.
Expects linear chain: 0080 → 0081_sponsored_ad → 0082_native_refresh_token
→ 0083–0085 (course-master renumbered) → 0086_alter_user_options (Meta-only).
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


def main() -> int:
    root = Path(__file__).resolve().parents[1]
    env = os.environ.copy()
    env["DJANGO_SETTINGS_MODULE"] = "wasewase.settings"
    env["PYTHONPATH"] = str(root)
    env.setdefault("WASE_NATIVE_JWT_AUTH_ENABLED", "0")
    env.setdefault("DJANGO_DEBUG", "1")
    # Prefer disposable sqlite; never inherit a stale local/dev DATABASE_PATH.
    for k in ("DATABASE_URL", "DATABASE_PATH", "PROD_DATABASE_URL"):
        env.pop(k, None)

    with tempfile.TemporaryDirectory(prefix="wase-mig-") as tmp:
        db = Path(tmp) / "check.sqlite3"
        env["WASE_TEST_SQLITE"] = str(db)
        setup = f"""
import os, django
os.environ['WASE_TEST_SQLITE'] = r'{db}'
os.environ.pop('DATABASE_PATH', None)
os.environ.pop('DATABASE_URL', None)
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'wasewase.settings')
django.setup()
from django.conf import settings
from django.db import connection
from django.core.management import call_command
from django.db.migrations.loader import MigrationLoader
assert str(settings.DATABASES['default']['NAME']) == r'{db}', settings.DATABASES['default']['NAME']
connection.close()
call_command('migrate', verbosity=0, interactive=False)
loader = MigrationLoader(connection, ignore_no_migrations=False)
nodes = sorted(n for n in loader.graph.nodes if n[0]=='app' and n[1].startswith('008'))
leaves = [n for n in loader.graph.leaf_nodes() if n[0]=='app']
print('008x_NODES', nodes)
print('APP_LEAVES', leaves)
print('HAS_0081_sponsor', ('app','0081_sponsored_ad') in loader.graph.nodes)
print('HAS_0081_native', ('app','0081_native_refresh_token') in loader.graph.nodes)
print('HAS_0082_native', ('app','0082_native_refresh_token') in loader.graph.nodes)
print('HAS_0083_course', ('app','0083_official_course_master') in loader.graph.nodes)
print('HAS_0084_import', ('app','0084_official_class_import_history') in loader.graph.nodes)
print('HAS_0085_indexes', ('app','0085_official_class_search_indexes') in loader.graph.nodes)
print('HAS_0086_user_meta', ('app','0086_alter_user_options') in loader.graph.nodes)
print('HAS_0083_merge', ('app','0083_merge_sponsored_ad_native_jwt') in loader.graph.nodes)
parents_0082 = loader.graph.node_map[('app','0082_native_refresh_token')].parents
print('0082_PARENTS', sorted(parents_0082))
assert ('app','0081_sponsored_ad') in loader.graph.nodes
assert ('app','0082_native_refresh_token') in loader.graph.nodes
assert ('app','0083_official_course_master') in loader.graph.nodes
assert ('app','0084_official_class_import_history') in loader.graph.nodes
assert ('app','0085_official_class_search_indexes') in loader.graph.nodes
assert ('app','0086_alter_user_options') in loader.graph.nodes
assert ('app','0081_native_refresh_token') not in loader.graph.nodes
assert ('app','0083_merge_sponsored_ad_native_jwt') not in loader.graph.nodes
assert leaves == [('app','0086_alter_user_options')]
assert ('app','0081_sponsored_ad') in parents_0082
assert ('app','0080_pushcampaign_timeline_post') not in parents_0082
print('DAG_OK_PHASE6_LINEAR_0086')
"""
        proc = run([sys.executable, "-c", setup], cwd=str(root), env=env)
        sys.stdout.write(proc.stdout)
        sys.stderr.write(proc.stderr)
        if proc.returncode != 0:
            return proc.returncode

    print("NOTE_PR13: stacking #13 then deleting files in #17 is OK only while unapplied.")
    print("NOTE_PR13: do NOT merge #13 alone into a shared DB that later drops those files.")
    print("NOTE_PHASE6: leaf is 0086; 0082 depends on 0081_sponsored_ad (not 0080).")
    print(
        "SAFE_ORDER: #8(sponsor 0081) -> rebase JWT(0082 dep 0081) -> "
        "renumber #4 to 0083–0085 -> 0086 Meta-only; see docs/MAIN_INTEGRATION_CANDIDATE.md"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
