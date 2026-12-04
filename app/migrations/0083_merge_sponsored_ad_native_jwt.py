# Merge leaf migrations from parallel unmerged workstreams:
# - 0081_sponsored_ad (PR #8 sponsor ads)
# - 0082_native_refresh_token (PR #10 native JWT, renumbered from 0081)
#
# Course-master pilot (PR #4) also uses 0081–0083 on a conflicting branch;
# that lineage must renumber after these land — not merged here.

from django.db import migrations


class Migration(migrations.Migration):

    dependencies = [
        ("app", "0081_sponsored_ad"),
        ("app", "0082_native_refresh_token"),
    ]

    operations = []
