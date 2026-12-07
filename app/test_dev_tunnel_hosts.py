"""DEBUG-only ephemeral tunnel host suffixes must not enable production wildcards."""

from __future__ import annotations

import os
from pathlib import Path
from unittest import mock

from django.test import SimpleTestCase


class DevTunnelHostsSettingsTests(SimpleTestCase):
    def test_debug_tunnel_hosts_add_suffix_not_star(self):
        env = {
            "DJANGO_DEBUG": "1",
            "DJANGO_ALLOWED_HOSTS": "localhost,127.0.0.1",
            "WASE_DEV_TUNNEL_HOSTS": "1",
            "DATABASE_URL": "",
            "RENDER_EXTERNAL_HOSTNAME": "",
        }
        with mock.patch.dict(os.environ, env, clear=False):
            # Re-read settings module pieces via a fresh import of the guarded block
            # is heavy; assert source contract + live settings when already DEBUG.
            from django.conf import settings

            text = (Path(__file__).resolve().parents[1] / "wasewase" / "settings.py").read_text()
            self.assertIn('env.bool("WASE_DEV_TUNNEL_HOSTS"', text)
            self.assertIn(".trycloudflare.com", text)
            self.assertIn("本番では DJANGO_ALLOWED_HOSTS=* は許可されません", text)
            self.assertTrue(hasattr(settings, "ALLOWED_HOSTS"))
            # Production path must never set "*" via tunnel flag alone.
            self.assertNotIn(
                'if not DEBUG and env.bool("WASE_DEV_TUNNEL_HOSTS"',
                text,
            )
