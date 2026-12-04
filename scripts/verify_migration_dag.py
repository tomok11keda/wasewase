#!/usr/bin/env python3
"""Disposable-DB migration DAG checks for JWT vs sponsor vs course-master.

Does not touch production. Prints leaf nodes and conflict notes.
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

    with tempfile.TemporaryDirectory(prefix="wase-mig-") as tmp:
        db = Path(tmp) / "check.sqlite3"
        # Force sqlite file via DJANGO - settings use SQLITE path from BASE_DIR by default.
        # Use manage.py migrate on a copied settings override through env if available.
        # Fallback: migrate default then inspect loader via django.
        env["WASE_TEST_SQLITE"] = str(db)
        setup = f"""
import os, django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'wasewase.settings')
django.setup()
from django.conf import settings
from django.db import connection
from django.core.management import call_command
from django.db.migrations.loader import MigrationLoader
# Use in-memory for isolation
settings.DATABASES['default'] = {{
    'ENGINE': 'django.db.backends.sqlite3',
    'NAME': r'{db}',
}}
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
print('HAS_0083_merge', ('app','0083_merge_sponsored_ad_native_jwt') in loader.graph.nodes)
assert ('app','0082_native_refresh_token') in loader.graph.nodes
assert ('app','0081_sponsored_ad') not in loader.graph.nodes
assert ('app','0083_merge_sponsored_ad_native_jwt') not in loader.graph.nodes
print('DAG_OK_JWT_DECOUPLED')
"""
        proc = run([sys.executable, "-c", setup], cwd=str(root), env=env)
        sys.stdout.write(proc.stdout)
        sys.stderr.write(proc.stderr)
        if proc.returncode != 0:
            return proc.returncode

    print("NOTE_PR13: stacking #13 then deleting files in #17 is OK only while unapplied.")
    print("NOTE_PR13: do NOT merge #13 alone into a shared DB that later drops those files.")
    print("NOTE_PR4: course-master 0081-0083 still conflicts; renumber after #8+#17.")
    print(
        "SAFE_ORDER: #8(sponsor 0081) -> rebase #17(0082 dep 0081) OR "
        "#17(0082 dep 0080) + #8(0081 dep 0080) + new empty merge; "
        "close/supersede #13 coupling approach; mobile #9-#11-#16-#18; #4 later."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
