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

from django.core.files.base import ContentFile
from django.db import transaction
from django.utils import timezone

from app.course_chat_services import join_course_talk, send_course_talk_message
from app.course_services import normalize_course_text
from app.dm_services import get_or_create_dm_room
from app.models import (
    Course,
    CourseEnrollment,
    CourseMeeting,
    CourseOffering,
    CourseReview,
    Organization,
    OrganizationMember,
    Product,
    TimelinePost,
    User,
    UserDirectMessage,
    UserProfile,
)


PASSWORD = os.environ.get("WASE_DEV_SEED_PASSWORD", "demo-pass-123")
PRIMARY_EMAIL = os.environ.get("WASE_DEV_SEED_EMAIL", "demo@waseda.jp")
# Smoke scripts historically used rn-seed@ — keep as second login alias.
ALIAS_EMAIL = os.environ.get("WASE_DEV_SEED_ALIAS_EMAIL", "rn-seed@waseda.jp")

# 1x1 PNG — enough for RN Image + flea list thumbnails on local MEDIA.
_TINY_PNG = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
    b"\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc\xf8\xcf"
    b"\xc0\x00\x00\x00\x03\x00\x01\x00\x05\xfe\xd4\xef\x00\x00\x00\x00IEND"
    b"\xaeB`\x82"
)

# Catalog for timetable / courses search (realistic-feeling titles; synthetic).
COURSE_CATALOG = [
    ("ミクロ経済学入門", "佐藤教授", 0, 1, "政治経済学部"),
    ("マクロ経済学", "鈴木教授", 1, 2, "政治経済学部"),
    ("統計学基礎", "田中教授", 2, 3, "商学部"),
    ("RNシード授業マーケティング論", "シード教授", 0, 2, "政治経済学部"),
    ("データサイエンス概論", "山田教授", 3, 2, "創造理工学部"),
    ("国際関係論", "高橋教授", 4, 1, "社会科学部"),
    ("線形代数学", "伊藤教授", 1, 3, "基幹理工学部"),
    ("プログラミング入門", "渡辺教授", 2, 4, "創造理工学部"),
]

FLEA_CATALOG = [
    ("ミクロ経済学の力（第3版）", 1800, "waseda", "ミクロ経済学入門", "佐藤教授"),
    ("統計学ノート（手書き）", 500, "toyama", "統計学基礎", "田中教授"),
    ("MacBook 充電器", 2500, "nishi_waseda", "", ""),
    ("関数電卓 Casio", 1200, "waseda", "線形代数学", "伊藤教授"),
    ("循環論法テキスト", 800, "other", "マクロ経済学", "鈴木教授"),
]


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


def _ensure_offering(
    *,
    title: str,
    instructor: str,
    day: int,
    period: int,
    school: str,
    year: int,
    created_by: User,
) -> CourseOffering:
    title_n = normalize_course_text(title)
    instructor_n = normalize_course_text(instructor)
    course, _ = Course.objects.get_or_create(
        title_normalized=title_n,
        defaults={"title": title},
    )
    offering, created = CourseOffering.objects.get_or_create(
        title_normalized=title_n,
        instructor_normalized=instructor_n,
        academic_year=year,
        semester=CourseOffering.Semester.SPRING,
        status=CourseOffering.Status.ACTIVE,
        defaults={
            "course": course,
            "title": title,
            "instructor": instructor,
            "day_of_week": day,
            "period_kind": CourseOffering.PeriodKind.PERIOD,
            "period": period,
            "school": school,
            "campus": "waseda",
            "source": CourseOffering.Source.ADMIN,
            "created_by": created_by,
        },
    )
    if created or not offering.meetings.exists():
        CourseMeeting.objects.get_or_create(
            offering=offering,
            day_of_week=day,
            period_kind=CourseOffering.PeriodKind.PERIOD,
            period=period,
        )
    return offering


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

    year = timezone.now().year
    offerings: list[CourseOffering] = []
    for title, instructor, day, period, school in COURSE_CATALOG:
        offerings.append(
            _ensure_offering(
                title=title,
                instructor=instructor,
                day=day,
                period=period,
                school=school,
                year=year,
                created_by=primary,
            )
        )

    # Primary enrolled in first catalog course (ミクロ) for timetable + talk.
    micro = offerings[0]
    marketing = next(
        (o for o in offerings if "マーケティング" in o.title), offerings[-1]
    )
    CourseEnrollment.objects.get_or_create(
        user=primary,
        offering=micro,
        defaults={"role": CourseEnrollment.Role.CURRENT},
    )
    CourseEnrollment.objects.get_or_create(
        user=primary,
        offering=marketing,
        defaults={"role": CourseEnrollment.Role.CURRENT},
    )
    if not CourseReview.objects.filter(user=partner, offering=micro).exists():
        CourseReview.objects.create(
            user=partner,
            offering=micro,
            overall_rating=4,
            difficulty_rating=3,
            workload_rating=3,
            attendance_rating=2,
            exam_rating=3,
            comment="[seed] ミクロのレビュー — 課題は多いが分かりやすい",
        )
    if not CourseReview.objects.filter(user=partner, offering=marketing).exists():
        CourseReview.objects.create(
            user=partner,
            offering=marketing,
            overall_rating=4,
            difficulty_rating=3,
            workload_rating=3,
            attendance_rating=2,
            exam_rating=3,
            comment="[seed] synthetic course review for RN smoke",
        )

    # Course talk: open room + seed a couple of messages (parity with Cap 授業掲示板).
    talk_room, _membership, _joined = join_course_talk(primary, micro)
    join_course_talk(partner, micro)
    if talk_room and talk_room.pk:
        from app.models import Message

        if Message.objects.filter(chat_room=talk_room).count() < 2:
            send_course_talk_message(
                talk_room, primary, "[seed] 来週の課題範囲だれか知ってますか？"
            )
            send_course_talk_message(
                talk_room, partner, "[seed] 第3章までだと思います！"
            )

    # Public student org for Discover / 見つける empty-state.
    org, _ = Organization.objects.get_or_create(
        slug="rn-seed-circle",
        defaults={
            "name": "RNシードサークル",
            "description": "開発用の合成学生団体。本番データではありません。",
            "category": Organization.Category.CIRCLE,
            "status": Organization.Status.ACTIVE,
            "is_listed": True,
            "is_verified": False,
        },
    )
    org_updates = []
    if org.status != Organization.Status.ACTIVE:
        org.status = Organization.Status.ACTIVE
        org_updates.append("status")
    if not org.is_listed:
        org.is_listed = True
        org_updates.append("is_listed")
    if org_updates:
        org.save(update_fields=org_updates)
    OrganizationMember.objects.get_or_create(
        organization=org,
        user=primary,
        defaults={"role": OrganizationMember.Role.OWNER},
    )

    # Flea products with local MEDIA images (relative /media/... URLs).
    product_ids: list[int] = []
    for idx, (name, price, campus, course_name, professor) in enumerate(FLEA_CATALOG):
        seller = primary if idx % 2 == 0 else partner
        product, created = Product.objects.get_or_create(
            seller=seller,
            name=name,
            defaults={
                "price": price,
                "description": f"[seed] {name} — disposable local flea item",
                "category": "textbook",
                "faculty": "政治経済学部",
                "handover_campus": campus,
                "course_name": course_name,
                "professor_name": professor,
                "status": Product.Status.AVAILABLE,
            },
        )
        if created or not product.image:
            filename = f"seed-flea-{idx + 1}.png"
            product.image.save(filename, ContentFile(_TINY_PNG), save=True)
        product_ids.append(product.pk)

    # One sold item for sold-state UI (no image overwrite).
    sold, sold_created = Product.objects.get_or_create(
        seller=partner,
        name="売り切れ教科書サンプル",
        defaults={
            "price": 900,
            "description": "[seed] sold placeholder",
            "category": "textbook",
            "faculty": "政治経済学部",
            "handover_campus": "waseda",
            "status": Product.Status.SOLD,
            "buyer": primary,
        },
    )
    if sold_created or not sold.image:
        sold.image.save("seed-flea-sold.png", ContentFile(_TINY_PNG), save=True)
    if sold.status != Product.Status.SOLD:
        sold.status = Product.Status.SOLD
        sold.buyer = primary
        sold.save(update_fields=["status", "buyer"])

    print("SEED_OK")
    print(f"PRIMARY_EMAIL={PRIMARY_EMAIL}")
    print(f"PASSWORD={PASSWORD}")
    print(f"PARTNER_EMAIL={partner.email}")
    print(f"PRIMARY_POSTS={TimelinePost.objects.filter(author=primary).count()}")
    print(f"DM_ROOM_ID={room.pk}")
    print(f"DM_MESSAGES={UserDirectMessage.objects.filter(room=room).count()}")
    print(f"COURSE_OFFERING_ID={micro.pk}")
    print(f"COURSE_OFFERING_COUNT={CourseOffering.objects.filter(status='active').count()}")
    print(f"COURSE_TALK_ROOM_ID={talk_room.pk}")
    print(f"ORG_SLUG={org.slug}")
    print(f"FLEA_PRODUCT_IDS={','.join(str(i) for i in product_ids)}")
    print(f"DB={host}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
