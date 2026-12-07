#!/usr/bin/env python3
"""Seed disposable/dev SQLite with synthetic campus data for RN real-API UX.

Never run against production. Creates only fake waseda.jp accounts and content.
Idempotent via fixed emails/usernames.

Default primary credentials match mobile login demo fields so Expo Go users
can tap Login without retyping (demo@waseda.jp / demo-pass-123).
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "wasewase.settings")
os.environ.setdefault("DJANGO_DEBUG", "1")
os.environ.setdefault("WASE_NATIVE_JWT_AUTH_ENABLED", "1")
os.environ.setdefault("BROWSE_MODE_GATE_ENABLED", "0")

import django

django.setup()

from django.db import transaction
from django.utils import timezone

from app.course_services import normalize_course_text
from app.dm_services import get_or_create_dm_room
from app.models import (
    Course,
    CourseEnrollment,
    CourseMeeting,
    CourseOffering,
    CourseReview,
    TimelinePost,
    User,
    UserDirectMessage,
    UserProfile,
)


PASSWORD = os.environ.get("WASE_DEV_SEED_PASSWORD", "demo-pass-123")
PRIMARY_EMAIL = os.environ.get("WASE_DEV_SEED_EMAIL", "demo@waseda.jp")
# Smoke scripts historically used rn-seed@ — keep as second login alias.
ALIAS_EMAIL = os.environ.get("WASE_DEV_SEED_ALIAS_EMAIL", "rn-seed@waseda.jp")


def _refuse_suspicious_db(host: str) -> None:
    blocked = ("onrender", "wasewase.com")
    if any(b in host.lower() for b in blocked) and "sqlite" not in host.lower():
        raise SystemExit(f"REFUSING suspicious DATABASE NAME: {host}")
    url = (os.environ.get("DATABASE_URL") or "").lower()
    if url and any(b in url for b in ("onrender", "wasewase.com", "amazonaws")):
        raise SystemExit("REFUSING production-like DATABASE_URL")


def _user(email: str, username: str, name: str) -> User:
    user, created = User.objects.get_or_create(
        email=email.lower(),
        defaults={
            "username": username,
            "is_active": True,
        },
    )
    user.set_password(PASSWORD)
    user.is_active = True
    if not user.username:
        user.username = username
    user.save()
    profile, _ = UserProfile.objects.get_or_create(user=user)
    updates = []
    if profile.name != name:
        profile.name = name
        updates.append("name")
    if not profile.terms_accepted:
        profile.terms_accepted = True
        profile.terms_accepted_at = timezone.now()
        profile.terms_version = profile.terms_version or "dev-seed"
        updates.extend(["terms_accepted", "terms_accepted_at", "terms_version"])
    if updates:
        profile.save(update_fields=list(dict.fromkeys(updates)))
    return user


@transaction.atomic
def main() -> int:
    host = ""
    try:
        from django.conf import settings

        host = str(settings.DATABASES["default"].get("NAME", ""))
    except Exception:
        host = ""
    _refuse_suspicious_db(host)

    primary = _user(PRIMARY_EMAIL, "demodemo", "デモ太郎")
    # Alias account for smoke harness / docs that still mention rn-seed@.
    if ALIAS_EMAIL.lower() != PRIMARY_EMAIL.lower():
        _user(ALIAS_EMAIL, "rnseed", "RN Seed User")

    buddies = [
        _user(f"rn-buddy{i}@waseda.jp", f"rnbuddy{i}", f"Buddy {i}")
        for i in range(1, 6)
    ]

    existing = TimelinePost.objects.filter(author=primary).count()
    target = int(os.environ.get("WASE_DEV_SEED_POSTS", "120"))
    to_create = max(0, target - existing)
    bulk = [
        TimelinePost(
            author=primary,
            body=f"[seed] synthetic post #{existing + i + 1} for feed scroll / perf probe",
        )
        for i in range(to_create)
    ]
    if bulk:
        TimelinePost.objects.bulk_create(bulk)

    for buddy in buddies:
        if TimelinePost.objects.filter(author=buddy).count() < 5:
            TimelinePost.objects.bulk_create(
                [
                    TimelinePost(
                        author=buddy,
                        body=f"[seed] buddy {buddy.username} post {n}",
                    )
                    for n in range(5)
                ]
            )

    partner = buddies[0]
    room, _ = get_or_create_dm_room(primary, partner)
    dm_target = int(os.environ.get("WASE_DEV_SEED_DM_MESSAGES", "80"))
    existing_dm = UserDirectMessage.objects.filter(room=room).count()
    dm_bulk = []
    for i in range(max(0, dm_target - existing_dm)):
        sender = primary if i % 2 == 0 else partner
        dm_bulk.append(
            UserDirectMessage(
                room=room,
                sender=sender,
                body=f"[seed] dm history #{existing_dm + i + 1}",
            )
        )
    if dm_bulk:
        UserDirectMessage.objects.bulk_create(dm_bulk)

    # Minimal course catalog so RN / smoke can exercise discover → detail → reviews.
    title = "RNシード授業マーケティング論"
    title_n = normalize_course_text(title)
    instructor = "シード教授"
    instructor_n = normalize_course_text(instructor)
    course, _ = Course.objects.get_or_create(
        title_normalized=title_n,
        defaults={"title": title},
    )
    year = timezone.now().year
    offering, created_offering = CourseOffering.objects.get_or_create(
        title_normalized=title_n,
        instructor_normalized=instructor_n,
        academic_year=year,
        semester=CourseOffering.Semester.SPRING,
        status=CourseOffering.Status.ACTIVE,
        defaults={
            "course": course,
            "title": title,
            "instructor": instructor,
            "day_of_week": 0,
            "period_kind": CourseOffering.PeriodKind.PERIOD,
            "period": 2,
            "school": "政治経済学部",
            "campus": "waseda",
            "source": CourseOffering.Source.ADMIN,
            "created_by": primary,
        },
    )
    if created_offering or not offering.meetings.exists():
        CourseMeeting.objects.get_or_create(
            offering=offering,
            day_of_week=0,
            period_kind=CourseOffering.PeriodKind.PERIOD,
            period=2,
        )
    CourseEnrollment.objects.get_or_create(
        user=primary,
        offering=offering,
        defaults={"role": CourseEnrollment.Role.CURRENT},
    )
    if not CourseReview.objects.filter(user=partner, offering=offering).exists():
        CourseReview.objects.create(
            user=partner,
            offering=offering,
            overall_rating=4,
            difficulty_rating=3,
            workload_rating=3,
            attendance_rating=2,
            exam_rating=3,
            comment="[seed] synthetic course review for RN smoke",
        )

    print("SEED_OK")
    print(f"PRIMARY_EMAIL={PRIMARY_EMAIL}")
    print(f"PASSWORD={PASSWORD}")
    print(f"PARTNER_EMAIL={partner.email}")
    print(f"PRIMARY_POSTS={TimelinePost.objects.filter(author=primary).count()}")
    print(f"DM_ROOM_ID={room.pk}")
    print(f"DM_MESSAGES={UserDirectMessage.objects.filter(room=room).count()}")
    print(f"COURSE_OFFERING_ID={offering.pk}")
    print(f"DB={host}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
