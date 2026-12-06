import secrets
import string

from django.conf import settings
from django.contrib.auth.models import AbstractUser, BaseUserManager
from django.db import models
from django.db.models.functions import Lower

from .constants import (
    FACULTY_CHOICES,
    GRADE_CHOICES,
    HANDLE_PATTERN,
    HANDOVER_CAMPUS_CHOICES,
)


class UserManager(BaseUserManager):
    def create_user(self, email, password=None, **extra_fields):
        if not email:
            raise ValueError("メールアドレスは必須です。")
        email = self.normalize_email(email).lower()
        user = self.model(email=email, **extra_fields)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_superuser(self, email, password=None, **extra_fields):
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        if extra_fields.get("is_staff") is not True:
            raise ValueError("スーパーユーザーは is_staff=True である必要があります。")
        if extra_fields.get("is_superuser") is not True:
            raise ValueError(
                "スーパーユーザーは is_superuser=True である必要があります。"
            )
        return self.create_user(email, password, **extra_fields)


class AccountIdentity(models.Model):
    """Same natural person across at most two User profiles.

    Password and university email stay on the credential User. This row only
    links profiles so staff can see they are the same person.
    """

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "アカウント同一性"
        verbose_name_plural = "アカウント同一性"

    def __str__(self) -> str:
        return f"identity:{self.pk}"


class User(AbstractUser):
    email = models.EmailField("メールアドレス", unique=True, null=True, blank=True)
    identity = models.ForeignKey(
        "AccountIdentity",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="users",
        verbose_name="アカウント同一性",
    )
    stripe_connect_account_id = models.CharField(
        max_length=255,
        blank=True,
        verbose_name="Stripe Connect アカウントID",
        help_text="acct_ で始まる Connect アカウントID（出品者の受取先）",
    )
    is_operator_verified = models.BooleanField(
        default=False,
        verbose_name="運営認証バッジ",
        help_text=(
            "WASEWASE運営が認証したアカウントとして表示します。"
            "メール認証、学生認証、大学公認を意味しません。"
        ),
    )

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = []

    objects = UserManager()

    class Meta:
<<<<<<< HEAD
        # Match historical migration state until formal L4 0086 clears options={}.
        verbose_name = "user"
        verbose_name_plural = "users"
=======
>>>>>>> c86a74f (Formal land step 4: RN product stack + Meta-only 0086.)
        constraints = [
            models.UniqueConstraint(
                Lower("username"),
                name="app_user_username_lower_uniq",
            ),
        ]

    def save(self, *args, **kwargs):
        if self.email == "":
            self.email = None
        elif self.email:
            self.email = type(self).objects.normalize_email(self.email).lower()
        assign_handle_after_insert = False
        if not self.username:
            self.username = self._generate_unique_username_without_pk()
            assign_handle_after_insert = True
        super().save(*args, **kwargs)
        if assign_handle_after_insert and self.pk:
            desired = self._generate_unique_username()
            if self.username != desired:
                self.username = desired
                super().save(update_fields=["username"])

    def _generate_unique_username_without_pk(self) -> str:
        alphabet = string.ascii_lowercase + string.digits
        for _ in range(50):
            suffix = "".join(secrets.choice(alphabet) for _ in range(8))
            candidate = f"user_{suffix}"
            if self._is_available_handle(candidate):
                return candidate
        return f"user_{secrets.token_hex(8)}"

    def _is_available_handle(self, candidate: str) -> bool:
        if not HANDLE_PATTERN.match(candidate):
            return False
        return (
            not User.objects.filter(username__iexact=candidate)
            .exclude(pk=self.pk)
            .exists()
        )

    def _generate_unique_username(self) -> str:
        candidates: list[str] = []
        if self.pk:
            candidates.append(f"user_{self.pk}")
            for suffix in range(1, 1000):
                candidates.append(f"user_{self.pk}_{suffix}")
        for _ in range(30):
            candidates.append(self._generate_unique_username_without_pk())
        seen: set[str] = set()
        for candidate in candidates:
            if candidate in seen:
                continue
            seen.add(candidate)
            if self._is_available_handle(candidate):
                return candidate
        raise ValueError("一意なハンドルを生成できませんでした。")


class UserProfile(models.Model):
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="profile",
    )
    name = models.CharField("名前", max_length=80, blank=True)
    bio = models.TextField("概要", blank=True)
    avatar = models.ImageField(
        "プロフィール画像",
        upload_to="avatars/",
        blank=True,
        null=True,
    )
    department = models.CharField(
        "学部",
        max_length=50,
        choices=FACULTY_CHOICES,
        blank=True,
    )
    grade = models.CharField(
        "学年",
        max_length=20,
        choices=GRADE_CHOICES,
        blank=True,
    )
    terms_accepted = models.BooleanField(
        "利用規約への同意",
        default=False,
        help_text="新規登録時に利用規約・プライバシーポリシーへ同意したか。",
    )
    terms_accepted_at = models.DateTimeField(
        "利用規約への同意日時",
        null=True,
        blank=True,
        help_text="同意した日時。既存ユーザーで正確な日時が不明な場合は空。",
    )
    terms_version = models.CharField(
        "同意した利用規約の版",
        max_length=64,
        blank=True,
        default="",
        help_text="同意した規約の版。既存ユーザーで正確な版が不明な場合は空。",
    )
    is_timetable_public = models.BooleanField(
        "時間割を公開する",
        default=False,
        help_text="true のとき他ユーザーのプロフィールから時間割を閲覧できる。",
    )
    is_private = models.BooleanField(
        "非公開アカウント",
        default=False,
        help_text="true のときフォローにはリクエスト承認が必要で、投稿等は承認フォロワーのみ閲覧可。",
    )
    ONBOARDING_STEP_PROFILE = "profile"
    ONBOARDING_STEP_FOLLOW = "follow"
    ONBOARDING_STEP_WELCOME = "welcome"
    ONBOARDING_STEP_CHOICES = [
        (ONBOARDING_STEP_PROFILE, "プロフィール"),
        (ONBOARDING_STEP_FOLLOW, "フォロー"),
        (ONBOARDING_STEP_WELCOME, "完了画面"),
    ]
    onboarding_step = models.CharField(
        "オンボーディングの位置",
        max_length=16,
        choices=ONBOARDING_STEP_CHOICES,
        default=ONBOARDING_STEP_PROFILE,
        help_text="未完了ユーザーが再開するステップ。完了後は参照しない。",
    )
    onboarding_completed_at = models.DateTimeField(
        "オンボーディング完了日時",
        null=True,
        blank=True,
        help_text="Welcome CTA でセット。NULL の一般ユーザーはオンボーディング対象。",
    )
    onboarding_exempt = models.BooleanField(
        "オンボーディング対象外",
        default=False,
        help_text="staff/superuser 以外のテストアカウントをゲートから除外する。",
    )
    last_seen_at = models.DateTimeField(
        "最終利用日時",
        null=True,
        blank=True,
        db_index=True,
        help_text="アプリ利用を観測した時刻。最大1時間に1回更新。User.last_login とは独立。",
    )

    def __str__(self) -> str:
        label = self.name or self.user.username
        dept = self.department or "未設定"
        return f"{label} ({dept})"

    @property
    def display_name(self) -> str:
        """アプリ内の表示名（ニックネーム）。未設定時はユーザーID。"""
        if self.name and self.name.strip():
            return self.name.strip()
        username = (
            User.objects.filter(pk=self.user_id)
            .values_list("username", flat=True)
            .first()
        )
        return username or self.user.username

    @property
    def department_grade_display(self) -> str:
        parts = [p for p in (self.department, self.grade) if p]
        return " ".join(parts)


class TimetableSlot(models.Model):
    """ユーザーごとの時間割セル（通常限・オンデマンド）。"""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="timetable_slots",
        verbose_name="ユーザー",
    )
    slot_key = models.CharField(
        "スロットキー",
        max_length=16,
        help_text="例: p1-d0（月曜1限）, od1-d2（水曜OD1）",
    )
    name = models.CharField("授業名", max_length=120, blank=True)
    room = models.CharField("教室", max_length=80, blank=True)
    credits = models.CharField("単位", max_length=20, blank=True)
    memo = models.TextField("進捗・課題メモ", blank=True)
    offering = models.ForeignKey(
        "CourseOffering",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="timetable_slots",
        verbose_name="開講授業",
    )
    meeting = models.ForeignKey(
        "CourseMeeting",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="timetable_slots",
        verbose_name="授業ミーティング",
    )
    updated_at = models.DateTimeField(auto_now=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "時間割スロット"
        verbose_name_plural = "時間割スロット"
        constraints = [
            models.UniqueConstraint(
                fields=["user", "slot_key"],
                name="unique_timetable_slot_per_user",
            )
        ]
        ordering = ["slot_key"]

    def __str__(self) -> str:
        label = self.name or "(空)"
        return f"{self.user_id}:{self.slot_key} {label}"


class Course(models.Model):
    """授業の概念的な親（例: マーケティング論）。"""

    title = models.CharField("授業名", max_length=120)
    title_normalized = models.CharField(
        "正規化授業名", max_length=120, blank=True, db_index=True
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "授業"
        verbose_name_plural = "授業"
        ordering = ["title"]
        constraints = [
            models.UniqueConstraint(
                fields=["title_normalized"],
                name="unique_course_title_normalized",
            )
        ]

    def __str__(self) -> str:
        return self.title


class CourseOffering(models.Model):
    """特定年度・学期・教員の開講インスタンス。

    曜日・時限は CourseMeeting（1対多）。
    day_of_week / period / period_kind は代表ミーティングの非正規化（互換用）。
    レビュー・履修・欠席・授業トークは Offering 単位で共通。
    """

    class Semester(models.TextChoices):
        SPRING = "spring", "春学期"
        FALL = "fall", "秋学期"
        FULL = "full", "通年"

    class PeriodKind(models.TextChoices):
        PERIOD = "period", "通常限"
        OD = "od", "オンデマンド"

    class Source(models.TextChoices):
        USER = "user", "ユーザー"
        ADMIN = "admin", "管理者"
        OFFICIAL = "official", "公式マスター"

    class Status(models.TextChoices):
        ACTIVE = "active", "有効"
        MERGED = "merged", "統合済み"
        HIDDEN = "hidden", "非表示"

    course = models.ForeignKey(
        Course,
        on_delete=models.CASCADE,
        related_name="offerings",
        verbose_name="授業",
    )
    academic_year = models.PositiveIntegerField("年度", db_index=True)
    semester = models.CharField(
        "学期",
        max_length=16,
        choices=Semester.choices,
        db_index=True,
    )
    title = models.CharField("授業名", max_length=120)
    title_normalized = models.CharField(
        "正規化授業名", max_length=120, blank=True, db_index=True
    )
    instructor = models.CharField("担当教員", max_length=120)
    instructor_normalized = models.CharField(
        "正規化教員名", max_length=120, blank=True, db_index=True
    )
    day_of_week = models.PositiveSmallIntegerField(
        "代表曜日",
        help_text="0=月 … 5=土（代表ミーティングの非正規化）",
    )
    period_kind = models.CharField(
        "代表時限種別",
        max_length=16,
        choices=PeriodKind.choices,
        default=PeriodKind.PERIOD,
    )
    period = models.PositiveSmallIntegerField("代表時限")
    school = models.CharField("学部", max_length=50, blank=True)
    campus = models.CharField("キャンパス", max_length=40, blank=True)
    room = models.CharField("教室", max_length=80, blank=True)
    credits = models.CharField("単位", max_length=20, blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="course_offerings_created",
        verbose_name="作成者",
    )
    source = models.CharField(
        "出典",
        max_length=16,
        choices=Source.choices,
        default=Source.USER,
    )
    status = models.CharField(
        "状態",
        max_length=16,
        choices=Status.choices,
        default=Status.ACTIVE,
        db_index=True,
    )
    merged_into = models.ForeignKey(
        "self",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="merged_from",
        verbose_name="統合先",
    )
    chat_room = models.OneToOneField(
        "ChatRoom",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="course_offering",
        verbose_name="授業トーク",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "開講授業"
        verbose_name_plural = "開講授業"
        ordering = ["title", "day_of_week", "period"]
        indexes = [
            models.Index(
                fields=[
                    "status",
                    "title_normalized",
                    "instructor_normalized",
                ]
            ),
            models.Index(
                fields=["status", "day_of_week", "period_kind", "period"]
            ),
            models.Index(fields=["academic_year", "semester", "status"]),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=[
                    "title_normalized",
                    "instructor_normalized",
                    "academic_year",
                    "semester",
                ],
                condition=models.Q(status="active"),
                name="uniq_active_course_offering_identity",
            )
        ]

    def __str__(self) -> str:
        return f"{self.title} ({self.instructor})"

    @property
    def slot_key(self) -> str:
        prefix = "od" if self.period_kind == self.PeriodKind.OD else "p"
        return f"{prefix}{self.period}-d{self.day_of_week}"


class CourseMeeting(models.Model):
    """開講授業の開催スロット（曜日・時限）。1 Offering に複数可。"""

    offering = models.ForeignKey(
        CourseOffering,
        on_delete=models.CASCADE,
        related_name="meetings",
        verbose_name="開講授業",
    )
    day_of_week = models.PositiveSmallIntegerField(
        "曜日",
        help_text="0=月 … 5=土",
    )
    period_kind = models.CharField(
        "時限種別",
        max_length=16,
        choices=CourseOffering.PeriodKind.choices,
        default=CourseOffering.PeriodKind.PERIOD,
    )
    period = models.PositiveSmallIntegerField("時限")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "授業ミーティング"
        verbose_name_plural = "授業ミーティング"
        ordering = ["day_of_week", "period_kind", "period", "pk"]
        constraints = [
            models.UniqueConstraint(
                fields=["offering", "day_of_week", "period_kind", "period"],
                name="unique_course_meeting_per_offering_slot",
            )
        ]
        indexes = [
            models.Index(
                fields=["day_of_week", "period_kind", "period"],
                name="app_coursem_day_of__7e2a1b_idx",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.offering_id}:{self.slot_key}"

    @property
    def slot_key(self) -> str:
        prefix = (
            "od" if self.period_kind == CourseOffering.PeriodKind.OD else "p"
        )
        return f"{prefix}{self.period}-d{self.day_of_week}"


class OfficialClass(models.Model):
    """公式／公開配当表由来の開講クラス（Option B）。

    CourseOffering とは分離。subject_key 等は取得できたときだけ埋める。
    未取得時は provisional_identity（配当表フィールド由来）で一意化する。
    """

    class PublicationStatus(models.TextChoices):
        RESEARCH_ONLY = "research_only", "研究検証のみ"
        INTERNAL = "internal", "内部"
        PUBLIC = "public", "公開可"

    academic_year = models.PositiveIntegerField("年度", db_index=True)
    school = models.CharField("学部", max_length=50, db_index=True)
    section = models.CharField("区分", max_length=120, blank=True)
    title = models.CharField("科目名", max_length=200)
    title_normalized = models.CharField(
        "正規化科目名", max_length=200, blank=True, db_index=True
    )
    haibun_class_no = models.CharField(
        "配当表クラス番号",
        max_length=16,
        blank=True,
        help_text="公開配当表のクラス列。シラバスクラスコードの代替ではない。",
    )
    instructor = models.CharField("担当教員", max_length=200, blank=True)
    instructor_normalized = models.CharField(
        "正規化教員名", max_length=200, blank=True, db_index=True
    )
    semester_code = models.CharField("学期コード", max_length=32, blank=True)
    semester_label = models.CharField("学期表示", max_length=32, blank=True)
    credits = models.CharField("単位", max_length=20, blank=True)
    modality_raw = models.CharField("授業実施方法", max_length=40, blank=True)
    is_cancelled = models.BooleanField("本年度休講", default=False)
    subject_key = models.CharField(
        "科目キー",
        max_length=32,
        blank=True,
        help_text="公式シラバスの科目キー。未取得なら空。推測生成禁止。",
    )
    syllabus_class_code = models.CharField(
        "シラバスクラスコード",
        max_length=16,
        blank=True,
        help_text="公式シラバスのクラスコード。未取得なら空。",
    )
    course_code = models.CharField("コースコード", max_length=32, blank=True)
    provisional_identity = models.CharField(
        "暫定識別子",
        max_length=64,
        unique=True,
        help_text="配当表フィールドから決定的に導出。公式キーの代替ではない。",
    )
    source_url = models.URLField("出典URL", blank=True)
    source_listing_page = models.URLField("掲載ページ", blank=True)
    source_extract_line = models.PositiveIntegerField("抽出行", default=0)
    source_raw_line = models.TextField("元行", blank=True)
    parse_flags = models.CharField("抽出フラグ", max_length=200, blank=True)
    needs_human_review = models.BooleanField(default=False)
    publication_status = models.CharField(
        "公開状態",
        max_length=32,
        choices=PublicationStatus.choices,
        default=PublicationStatus.RESEARCH_ONLY,
        db_index=True,
    )
    canonical_offering = models.ForeignKey(
        CourseOffering,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="official_canonical_for",
        verbose_name="正規CourseOffering",
        help_text="新規履修・共通トークの受け皿。他Offeringの自動統合はしない。",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "公式開講クラス"
        verbose_name_plural = "公式開講クラス"
        ordering = ["academic_year", "school", "title", "haibun_class_no", "pk"]
        indexes = [
            models.Index(fields=["academic_year", "school", "title_normalized"]),
            models.Index(fields=["subject_key", "syllabus_class_code"]),
            models.Index(
                fields=["publication_status", "academic_year", "school"],
                name="app_officia_pub_ys_idx",
            ),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=["academic_year", "subject_key", "syllabus_class_code"],
                condition=models.Q(subject_key__gt="")
                & models.Q(syllabus_class_code__gt=""),
                name="uniq_official_class_syllabus_identity",
            )
        ]

    def __str__(self) -> str:
        return f"{self.academic_year} {self.school} {self.title} #{self.haibun_class_no}"


class OfficialMeeting(models.Model):
    """OfficialClass の曜日・時限。"""

    official_class = models.ForeignKey(
        OfficialClass,
        on_delete=models.CASCADE,
        related_name="meetings",
        verbose_name="公式開講クラス",
    )
    day_of_week = models.PositiveSmallIntegerField(
        "曜日", null=True, blank=True, help_text="0=月 … 6=日。ODはnull可。"
    )
    period = models.PositiveSmallIntegerField("時限", null=True, blank=True)
    period_kind = models.CharField(
        "時限種別",
        max_length=16,
        choices=CourseOffering.PeriodKind.choices,
        default=CourseOffering.PeriodKind.PERIOD,
    )
    raw = models.CharField("元表記", max_length=32, blank=True)
    fingerprint = models.CharField("指紋", max_length=64, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "公式ミーティング"
        verbose_name_plural = "公式ミーティング"
        ordering = ["id"]
        indexes = [
            models.Index(
                fields=["day_of_week", "period", "period_kind"],
                name="app_offmeet_slot_idx",
            ),
        ]


class OfferingOfficialLink(models.Model):
    """既存 CourseOffering と OfficialClass の対応（1 Offering = 最大1公式）。"""

    class MatchMethod(models.TextChoices):
        MANUAL = "manual", "人手"
        SUGGESTED = "suggested", "候補"
        CREATED_FROM_OFFICIAL = "created_from_official", "公式から作成"
        EXACT_PROVISIONAL = "exact_provisional", "暫定キー一致"

    offering = models.OneToOneField(
        CourseOffering,
        on_delete=models.CASCADE,
        related_name="official_link",
        verbose_name="開講授業",
    )
    official_class = models.ForeignKey(
        OfficialClass,
        on_delete=models.CASCADE,
        related_name="offering_links",
        verbose_name="公式開講クラス",
    )
    match_method = models.CharField(
        "対応方法",
        max_length=32,
        choices=MatchMethod.choices,
        default=MatchMethod.MANUAL,
    )
    confidence = models.FloatField("信頼度", default=1.0)
    reviewed_at = models.DateTimeField("確認日時", null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "開講公式リンク"
        verbose_name_plural = "開講公式リンク"
        indexes = [
            models.Index(fields=["official_class", "match_method"]),
        ]

    def __str__(self) -> str:
        return f"offering={self.offering_id} → official={self.official_class_id}"


class OfficialClassImportBatch(models.Model):
    """公式CSVインポートの実行履歴（dry-run含む）。"""

    class Status(models.TextChoices):
        DRY_RUN = "dry_run", "ドライラン"
        COMMITTED = "committed", "コミット済"
        FAILED = "failed", "失敗"

    source_path = models.CharField("CSVパス", max_length=500)
    source_sha256 = models.CharField("CSV SHA256", max_length=64, blank=True)
    dry_run = models.BooleanField("ドライラン", default=True)
    publication_status = models.CharField(
        "適用公開状態",
        max_length=32,
        default=OfficialClass.PublicationStatus.RESEARCH_ONLY,
    )
    status = models.CharField(
        "状態",
        max_length=16,
        choices=Status.choices,
        default=Status.DRY_RUN,
        db_index=True,
    )
    total_rows = models.PositiveIntegerField(default=0)
    created_count = models.PositiveIntegerField(default=0)
    updated_count = models.PositiveIntegerField(default=0)
    skipped_duplicate_count = models.PositiveIntegerField(default=0)
    rejected_count = models.PositiveIntegerField(default=0)
    summary_json = models.TextField("サマリJSON", blank=True)
    error_message = models.TextField("エラー", blank=True)
    started_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="official_class_import_batches",
        verbose_name="実行者",
    )
    started_at = models.DateTimeField(auto_now_add=True)
    finished_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        verbose_name = "公式CSVインポート履歴"
        verbose_name_plural = "公式CSVインポート履歴"
        ordering = ["-started_at"]

    def __str__(self) -> str:
        mode = "dry-run" if self.dry_run else "commit"
        return f"#{self.pk} {mode} {self.source_path} ({self.status})"


class OfficialClassImportRow(models.Model):
    """インポート1行分の結果。"""

    class Action(models.TextChoices):
        CREATE = "create", "作成"
        UPDATE = "update", "更新"
        SKIP_DUPLICATE = "skip_duplicate_in_file", "ファイル内重複スキップ"
        REJECT = "reject", "却下"
        UNCHANGED = "unchanged", "変更なし"

    batch = models.ForeignKey(
        OfficialClassImportBatch,
        on_delete=models.CASCADE,
        related_name="rows",
        verbose_name="バッチ",
    )
    line_no = models.PositiveIntegerField("行番号")
    action = models.CharField("アクション", max_length=32, choices=Action.choices)
    provisional_identity = models.CharField("暫定識別子", max_length=64, blank=True)
    title = models.CharField("科目名", max_length=200, blank=True)
    reasons = models.CharField("理由", max_length=500, blank=True)
    official_class = models.ForeignKey(
        OfficialClass,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="import_rows",
        verbose_name="公式クラス",
    )

    class Meta:
        verbose_name = "公式CSVインポート行"
        verbose_name_plural = "公式CSVインポート行"
        ordering = ["batch_id", "line_no"]
        indexes = [
            models.Index(fields=["batch", "action"]),
        ]

    def __str__(self) -> str:
        return f"batch={self.batch_id} L{self.line_no} {self.action}"
class CourseEnrollment(models.Model):
    """ユーザーの履修（時間割登録）状態。"""

    class Role(models.TextChoices):
        CURRENT = "current", "履修中"
        PAST = "past", "過去履修"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="course_enrollments",
        verbose_name="ユーザー",
    )
    offering = models.ForeignKey(
        CourseOffering,
        on_delete=models.CASCADE,
        related_name="enrollments",
        verbose_name="開講授業",
    )
    role = models.CharField(
        "役割",
        max_length=16,
        choices=Role.choices,
        default=Role.CURRENT,
        db_index=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "履修"
        verbose_name_plural = "履修"
        constraints = [
            models.UniqueConstraint(
                fields=["user", "offering"],
                name="unique_course_enrollment_per_user",
            )
        ]
        indexes = [
            models.Index(fields=["offering", "role"]),
        ]

    def __str__(self) -> str:
        return f"{self.user_id}:{self.offering_id} ({self.role})"


class CourseReview(models.Model):
    """開講授業レビュー（1ユーザー1件）。"""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="course_reviews",
        verbose_name="ユーザー",
    )
    offering = models.ForeignKey(
        CourseOffering,
        on_delete=models.CASCADE,
        related_name="reviews",
        verbose_name="開講授業",
    )
    overall_rating = models.PositiveSmallIntegerField("総合評価")
    difficulty_rating = models.PositiveSmallIntegerField("単位取得難易度")
    workload_rating = models.PositiveSmallIntegerField("課題量")
    attendance_rating = models.PositiveSmallIntegerField("出席重要度")
    exam_rating = models.PositiveSmallIntegerField("試験")
    comment = models.TextField("コメント", blank=True, max_length=1000)
    is_hidden = models.BooleanField(
        "非表示",
        default=False,
        db_index=True,
        help_text="モデレーションにより一覧から隠す",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "授業レビュー"
        verbose_name_plural = "授業レビュー"
        constraints = [
            models.UniqueConstraint(
                fields=["user", "offering"],
                name="unique_course_review_per_user",
            )
        ]
        ordering = ["-updated_at"]

    def __str__(self) -> str:
        return f"review {self.offering_id} by {self.user_id}"


class CalendarEvent(models.Model):
    """ユーザー個人のカレンダー予定（時間割タブのカレンダービュー用）。"""

    class Category(models.TextChoices):
        CLASS = "class", "授業"
        ASSIGNMENT = "assignment", "課題"
        EXAM = "exam", "テスト"
        SEMINAR = "seminar", "ゼミ"
        CLUB = "club", "サークル"
        OTHER = "other", "その他"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="calendar_events",
        verbose_name="ユーザー",
    )
    title = models.CharField("予定名", max_length=120)
    date = models.DateField("日付", db_index=True)
    start_time = models.TimeField("開始時刻", null=True, blank=True)
    end_time = models.TimeField("終了時刻", null=True, blank=True)
    memo = models.TextField("メモ", blank=True)
    category = models.CharField(
        "カテゴリ",
        max_length=20,
        choices=Category.choices,
        default=Category.OTHER,
        db_index=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "カレンダー予定"
        verbose_name_plural = "カレンダー予定"
        ordering = ["date", "start_time", "pk"]
        indexes = [
            models.Index(fields=["user", "date"], name="app_calenda_user_id_7c8a1d_idx"),
        ]

    def __str__(self) -> str:
        return f"{self.user_id}:{self.date} {self.title}"


class CourseCalendarException(models.Model):
    """時間割由来のカレンダー授業に対する日付単位の例外。

    TimetableSlot / CourseEnrollment は変更しない。
    現状は status=skipped（その日だけカレンダー非表示）のみ。
    """

    class Status(models.TextChoices):
        SKIPPED = "skipped", "非表示"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="course_calendar_exceptions",
        verbose_name="ユーザー",
    )
    offering = models.ForeignKey(
        CourseOffering,
        on_delete=models.CASCADE,
        related_name="calendar_exceptions",
        verbose_name="開講授業",
    )
    date = models.DateField("対象日", db_index=True)
    status = models.CharField(
        "状態",
        max_length=20,
        choices=Status.choices,
        default=Status.SKIPPED,
        db_index=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "授業カレンダー例外"
        verbose_name_plural = "授業カレンダー例外"
        ordering = ["-date", "-pk"]
        constraints = [
            models.UniqueConstraint(
                fields=["user", "offering", "date"],
                name="unique_course_calendar_exception_per_day",
            )
        ]
        indexes = [
            models.Index(fields=["user", "date"], name="app_cce_user_date_idx"),
            models.Index(fields=["user", "status"], name="app_cce_user_status_idx"),
        ]

    def __str__(self) -> str:
        return f"{self.user_id}:{self.offering_id}@{self.date} ({self.status})"


class CourseAttendanceRecord(models.Model):
    """ユーザー個人の欠席記録（日付単位）。

    欠席回数は本テーブルの件数から算出する（整数カウンターは持たない）。
    CourseCalendarException（休講等の予定非表示）とは独立。
    週複数回開講でも Offering 単位で共通（Meeting は時間割セル用）。
    """

    class Status(models.TextChoices):
        ABSENT = "absent", "欠席"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="course_attendance_records",
        verbose_name="ユーザー",
    )
    offering = models.ForeignKey(
        CourseOffering,
        on_delete=models.CASCADE,
        related_name="attendance_records",
        verbose_name="開講授業",
        help_text="その日の開催スロットに対応する Offering",
    )
    date = models.DateField("対象日", db_index=True)
    status = models.CharField(
        "状態",
        max_length=20,
        choices=Status.choices,
        default=Status.ABSENT,
        db_index=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "授業欠席記録"
        verbose_name_plural = "授業欠席記録"
        ordering = ["-date", "-pk"]
        constraints = [
            models.UniqueConstraint(
                fields=["user", "offering", "date"],
                name="unique_course_attendance_per_day",
            )
        ]
        indexes = [
            models.Index(fields=["user", "date"], name="app_coursea_user_id_d1c2a0_idx"),
            models.Index(fields=["user", "status"], name="app_coursea_user_id_8f3e1b_idx"),
            models.Index(fields=["offering", "date"], name="app_coursea_offerin_4a9c2d_idx"),
        ]

    def __str__(self) -> str:
        return f"{self.user_id}:{self.offering_id}@{self.date} ({self.status})"


class Follow(models.Model):
    """承認済みフォロー関係のみを保持する（pending は FollowRequest）。"""

    follower = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="following",
    )
    following = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="followers",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["follower", "following"],
                name="unique_follow_relationship",
            )
        ]
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.follower_id} → {self.following_id}"


class FollowRequest(models.Model):
    """非公開アカウント向けのフォローリクエスト（pending のみ）。"""

    from_user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="follow_requests_sent",
    )
    to_user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="follow_requests_received",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["from_user", "to_user"],
                name="unique_follow_request",
            ),
            models.CheckConstraint(
                condition=~models.Q(from_user=models.F("to_user")),
                name="follow_request_no_self",
            ),
        ]
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"request {self.from_user_id} → {self.to_user_id}"


class SignupOTP(models.Model):
    """新規登録メール認証用のワンタイムコード（平文は保存しない）。"""

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="signup_otp",
    )
    code_hash = models.CharField(max_length=128)
    expires_at = models.DateTimeField()
    failed_attempts = models.PositiveSmallIntegerField(default=0)

    def __str__(self) -> str:
        return f"OTP for {self.user.email} (expires {self.expires_at})"


class PasswordResetOTP(models.Model):
    """パスワード再設定用のワンタイムコード（平文は保存しない）。"""

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="password_reset_otp",
    )
    code_hash = models.CharField(max_length=128)
    expires_at = models.DateTimeField()
    failed_attempts = models.PositiveSmallIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self) -> str:
        return f"Password reset OTP for {self.user.email} (expires {self.expires_at})"


class Product(models.Model):
    class Status(models.TextChoices):
        AVAILABLE = "available", "出品中"
        PENDING = "pending", "取引中"
        SOLD = "sold", "売り切れ"

    # 旧ステータス値（DB移行前のデータ互換）
    _LEGACY_PENDING = "trading"
    _LEGACY_SOLD = "sold_out"

    seller = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="products",
        null=True,
        blank=True,
    )
    name = models.CharField(max_length=255)
    price = models.PositiveIntegerField()
    description = models.TextField(blank=True)
    category = models.CharField(max_length=100)
    faculty = models.CharField(max_length=50, choices=FACULTY_CHOICES, blank=True)
    handover_campus = models.CharField(
        "受け渡しキャンパス",
        max_length=32,
        choices=HANDOVER_CAMPUS_CHOICES,
        blank=True,
        default="",
        db_index=True,
    )
    course_name = models.CharField(max_length=120, blank=True, verbose_name="授業名")
    professor_name = models.CharField(max_length=120, blank=True, verbose_name="教授名")
    buyer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        related_name="purchases",
        null=True,
        blank=True,
    )
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.AVAILABLE,
    )
    image = models.ImageField(upload_to="products/", blank=True)
    image_url = models.URLField(blank=True, default="")
    seller_trade_completed = models.BooleanField(default=False)
    buyer_trade_completed = models.BooleanField(default=False)
    stripe_checkout_session_id = models.CharField(
        max_length=255,
        blank=True,
        help_text="進行中の Stripe Checkout Session ID",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    timeline_share_post = models.OneToOneField(
        "TimelinePost",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="shared_product",
        verbose_name="タイムラインシェア投稿",
    )
    is_removed = models.BooleanField("運営削除", default=False, db_index=True)
    removed_at = models.DateTimeField("削除日時", null=True, blank=True)
    removed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        related_name="removed_products",
        null=True,
        blank=True,
    )

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return self.name

    @property
    def is_sold(self) -> bool:
        return self.status in (self.Status.SOLD, self._LEGACY_SOLD)

    @property
    def is_pending(self) -> bool:
        return self.status in (self.Status.PENDING, self._LEGACY_PENDING)

    @property
    def is_trading(self) -> bool:
        """後方互換: 取引確定中（pending）。"""
        return self.is_pending

    @property
    def is_available(self) -> bool:
        return self.status == self.Status.AVAILABLE


class Comment(models.Model):
    product = models.ForeignKey(
        Product,
        on_delete=models.CASCADE,
        related_name="comments",
        null=True,
        blank=True,
    )
    timeline_post = models.ForeignKey(
        "TimelinePost",
        on_delete=models.CASCADE,
        related_name="comments",
        null=True,
        blank=True,
    )
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        related_name="comments",
        null=True,
        blank=True,
    )
    body = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)
    is_removed = models.BooleanField("運営削除", default=False, db_index=True)
    removed_at = models.DateTimeField("削除日時", null=True, blank=True)
    removed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        related_name="removed_comments",
        null=True,
        blank=True,
    )
    parent_comment = models.ForeignKey(
        "self",
        on_delete=models.SET_NULL,
        related_name="replies",
        null=True,
        blank=True,
        verbose_name="親コメント",
    )
    is_author_deleted = models.BooleanField(
        "投稿者削除",
        default=False,
        db_index=True,
    )

    class Meta:
        ordering = ["created_at"]
        indexes = [
            models.Index(
                fields=["timeline_post", "parent_comment", "created_at"],
                name="app_comment_thread_idx",
            ),
        ]

    def __str__(self) -> str:
        if self.product_id:
            return f"{self.product.name} へのコメント"
        if self.timeline_post_id:
            label = self.timeline_post.course_name or "タイムライン"
            return f"{label} への返信"
        return self.body[:30]


class Like(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="likes",
    )
    product = models.ForeignKey(
        Product, on_delete=models.CASCADE, related_name="likes"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["user", "product"], name="unique_user_product_like"
            )
        ]
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.user} → {self.product.name}"


class Notification(models.Model):
    recipient = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="notifications",
    )
    message = models.TextField()
    link = models.CharField(max_length=255, blank=True)
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.recipient}: {self.message[:30]}"


class DevicePushToken(models.Model):
    """FCM 登録トークン（Capacitor + Firebase Messaging 用）。

    iOS の生 APNs デバイストークンは保存しない。
    """

    class Platform(models.TextChoices):
        IOS = "ios", "iOS"
        ANDROID = "android", "Android"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="device_push_tokens",
    )
    token = models.CharField("デバイストークン", max_length=512, unique=True)
    platform = models.CharField(
        "プラットフォーム",
        max_length=16,
        choices=Platform.choices,
        default=Platform.IOS,
    )
    updated_at = models.DateTimeField("更新日時", auto_now=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-updated_at"]

    def __str__(self) -> str:
        return f"{self.user_id} ({self.platform})"


class PushCampaign(models.Model):
    """運営による一度きりの一斉プッシュ。in-app Notification は作らない。

    コミュニティスレッドか通常タイムライン投稿のどちらか一方を対象にする。
    """

    class Mode(models.TextChoices):
        TEST = "test", "テスト端末"
        BROADCAST = "broadcast", "一斉配信"

    class Status(models.TextChoices):
        READY = "ready", "準備済み"
        SENDING = "sending", "送信中"
        COMPLETED = "completed", "完了"

    campaign_key = models.CharField("キャンペーンキー", max_length=80, unique=True)
    thread = models.ForeignKey(
        "CommunityThread",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="push_campaigns",
    )
    thread_id_snapshot = models.PositiveIntegerField(
        "スレッドID",
        null=True,
        blank=True,
    )
    community_slug = models.SlugField(
        "コミュニティslug",
        max_length=80,
        blank=True,
        default="",
    )
    timeline_post = models.ForeignKey(
        "TimelinePost",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="push_campaigns",
    )
    timeline_post_id_snapshot = models.PositiveIntegerField(
        "タイムライン投稿ID",
        null=True,
        blank=True,
    )
    title = models.CharField("通知タイトル", max_length=80)
    body = models.CharField("通知本文", max_length=200)
    link = models.CharField("ディープリンク", max_length=255)
    mode = models.CharField(max_length=16, choices=Mode.choices)
    status = models.CharField(
        max_length=16,
        choices=Status.choices,
        default=Status.READY,
        db_index=True,
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_push_campaigns",
    )
    eligible_user_count = models.PositiveIntegerField(default=0)
    token_count = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    started_at = models.DateTimeField(null=True, blank=True)
    finished_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
        verbose_name = "プッシュキャンペーン"
        verbose_name_plural = "プッシュキャンペーン"

    def __str__(self) -> str:
        return self.campaign_key


class PushCampaignRecipient(models.Model):
    """キャンペーン開始時に固定した送信対象。同一キャンペーン×ユーザーは1行。"""

    class Status(models.TextChoices):
        PENDING = "pending", "未送信"
        SENDING = "sending", "送信中"
        SENT = "sent", "送信済み"
        FAILED = "failed", "失敗"
        UNKNOWN = "unknown", "結果不明"

    campaign = models.ForeignKey(
        PushCampaign,
        on_delete=models.CASCADE,
        related_name="recipients",
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="push_campaign_receipts",
    )
    status = models.CharField(
        max_length=16,
        choices=Status.choices,
        default=Status.PENDING,
        db_index=True,
    )
    success_count = models.PositiveIntegerField(default=0)
    reason = models.CharField(max_length=64, blank=True)
    claimed_at = models.DateTimeField(null=True, blank=True)
    finished_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["campaign", "user"],
                name="app_pushcampaignrecipient_campaign_user_uniq",
            )
        ]
        indexes = [
            models.Index(
                fields=["campaign", "status"],
                name="app_push_rcpt_camp_status_idx",
            )
        ]
        verbose_name = "プッシュキャンペーン送信対象"
        verbose_name_plural = "プッシュキャンペーン送信対象"

    def __str__(self) -> str:
        return f"{self.campaign_id}:{self.user_id}:{self.status}"


class RetentionPushSend(models.Model):
    """Retention 系プッシュの送信記録。既存 1:1 / 一斉配信とは独立。"""

    class Kind(models.TextChoices):
        POPULAR_POST = "popular_post", "人気投稿"

    class Status(models.TextChoices):
        SENDING = "sending", "送信中"
        SENT = "sent", "送信済み"
        FAILED = "failed", "失敗"
        UNKNOWN = "unknown", "結果不明"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="retention_push_sends",
        verbose_name="ユーザー",
    )
    kind = models.CharField(
        "種類",
        max_length=32,
        choices=Kind.choices,
        default=Kind.POPULAR_POST,
        db_index=True,
    )
    object_id = models.CharField(
        "対象ID",
        max_length=64,
        blank=True,
        default="",
        help_text="popular_post では TimelinePost.pk。",
    )
    status = models.CharField(
        max_length=16,
        choices=Status.choices,
        default=Status.SENDING,
        db_index=True,
    )
    local_date = models.DateField("送信日（Asia/Tokyo）", db_index=True)
    success_count = models.PositiveIntegerField(default=0)
    reason = models.CharField(max_length=64, blank=True)
    link = models.CharField("ディープリンク", max_length=255, blank=True)
    sent_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "Retentionプッシュ送信"
        verbose_name_plural = "Retentionプッシュ送信"
        ordering = ["-created_at"]
        indexes = [
            models.Index(
                fields=["user", "created_at"],
                name="app_rps_user_created_idx",
            ),
            models.Index(
                fields=["user", "kind", "object_id"],
                name="app_rps_user_kind_obj_idx",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.user_id}:{self.kind}:{self.object_id}:{self.status}"


class ContentReport(models.Model):
    """ユーザーからの UGC 通報。"""

    class TargetType(models.TextChoices):
        POST = "post", "タイムライン投稿"
        COMMENT = "comment", "コメント"
        USER = "user", "ユーザー"
        PRODUCT = "product", "出品"
        COURSE_OFFERING = "course_offering", "開講授業"
        COURSE_REVIEW = "course_review", "授業レビュー"
        CHAT_MESSAGE = "chat_message", "チャットメッセージ"
        COMMUNITY_THREAD = "community_thread", "コミュニティ投稿"
        COMMUNITY_REPLY = "community_reply", "コミュニティ返信"

    class Reason(models.TextChoices):
        SPAM = "spam", "スパム・宣伝"
        HARASSMENT = "harassment", "嫌がらせ・誹謗中傷"
        INAPPROPRIATE = "inappropriate", "不適切な内容"
        FRAUD = "fraud", "詐欺・虚偽出品"
        OTHER = "other", "その他"

    reporter = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="content_reports_sent",
    )
    target_type = models.CharField(
        "対象種別",
        max_length=16,
        choices=TargetType.choices,
    )
    target_id = models.PositiveIntegerField("対象ID")
    reason = models.CharField(
        "理由",
        max_length=32,
        choices=Reason.choices,
    )
    detail = models.TextField("詳細", blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    handled_at = models.DateTimeField(
        "対応日時",
        null=True,
        blank=True,
        db_index=True,
        help_text="運営が対象コンテンツを対応済みにした日時。未対応は空。",
    )
    handled_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="content_reports_handled",
        verbose_name="対応者",
    )

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["reporter", "target_type", "target_id"],
                name="unique_content_report_per_user_target",
            )
        ]

    def __str__(self) -> str:
        return f"{self.reporter_id} → {self.target_type}:{self.target_id}"


class UserBlock(models.Model):
    """ユーザーブロック（相手の投稿・出品を非表示）。"""

    blocker = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="blocks_initiated",
    )
    blocked = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="blocks_received",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["blocker", "blocked"],
                name="unique_user_block",
            )
        ]

    def __str__(self) -> str:
        return f"{self.blocker_id} ⊘ {self.blocked_id}"


class Review(models.Model):
    class Rating(models.IntegerChoices):
        BAD = 1, "悪い"
        NORMAL = 2, "普通"
        GOOD = 3, "良い"

    product = models.ForeignKey(
        Product, on_delete=models.CASCADE, related_name="reviews"
    )
    reviewer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="reviews_given",
    )
    reviewee = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="reviews_received",
    )
    rating = models.IntegerField(choices=Rating.choices)
    comment = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["product", "reviewer"], name="unique_review_per_product"
            )
        ]
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.reviewer} → {self.reviewee} ({self.rating})"

    @property
    def rating_stars(self) -> str:
        return "★" * self.rating


class TradeMessage(models.Model):
    product = models.ForeignKey(
        Product, on_delete=models.CASCADE, related_name="trade_messages"
    )
    sender = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="trade_messages",
    )
    body = models.CharField(max_length=200)
    is_preset = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]

    def __str__(self) -> str:
        return f"{self.sender}: {self.body[:30]}"


class ChatRoom(models.Model):
    """商品 × 購入希望者ごとのチャットルーム（ジモティー型）。"""

    class Kind(models.TextChoices):
        PRODUCT = "product", "商品チャット"
        GROUP = "group", "グループチャット"
        COURSE = "course", "授業トーク"
        RECRUITING = "recruiting", "新歓チャット"

    class DealStatus(models.TextChoices):
        NEGOTIATING = "negotiating", "交渉中"
        CONFIRMED = "confirmed", "取引確定"
        CLOSED = "closed", "終了"

    kind = models.CharField(
        max_length=20,
        choices=Kind.choices,
        default=Kind.PRODUCT,
        db_index=True,
    )
    # グループチャット時の表示名（任意）。既存の「商品チャット」では未使用。
    name = models.CharField(max_length=120, blank=True, default="")
    # グループ作成者（任意）。既存の「商品チャット」では未使用。
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="chat_rooms_created_by",
    )

    product = models.ForeignKey(
        Product,
        on_delete=models.CASCADE,
        related_name="chat_rooms",
        null=True,
        blank=True,
    )
    buyer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="product_chat_rooms",
        null=True,
        blank=True,
    )
    deal_status = models.CharField(
        max_length=20,
        choices=DealStatus.choices,
        default=DealStatus.NEGOTIATING,
        db_index=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["product", "buyer"],
                name="unique_product_buyer_chat_room",
            )
        ]

    def __str__(self) -> str:
        if self.kind == ChatRoom.Kind.COURSE:
            offering = getattr(self, "course_offering", None)
            if offering is not None:
                return f"授業トーク: {offering.title}"
            return f"授業トーク #{self.pk}"
        if self.kind == ChatRoom.Kind.GROUP:
            return self.name or f"グループチャット #{self.pk}"
        if self.kind == ChatRoom.Kind.RECRUITING:
            return self.name or f"新歓チャット #{self.pk}"
        if self.product_id and self.buyer_id:
            return f"{self.product.name} × {self.buyer.username}"
        return f"チャットルーム #{self.pk}"

    @property
    def is_negotiating(self) -> bool:
        return self.deal_status == self.DealStatus.NEGOTIATING

    @property
    def is_confirmed(self) -> bool:
        return self.deal_status == self.DealStatus.CONFIRMED

    @property
    def is_closed(self) -> bool:
        return self.deal_status == self.DealStatus.CLOSED


class Message(models.Model):
    chat_room = models.ForeignKey(
        ChatRoom,
        on_delete=models.CASCADE,
        related_name="messages",
    )
    sender = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="chat_messages",
        null=True,
        blank=True,
    )
    body = models.TextField(max_length=500)
    is_system = models.BooleanField(default=False, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]

    def __str__(self) -> str:
        if self.is_system or not self.sender_id:
            return f"[system] {self.body[:30]}"
        return f"{self.sender}: {self.body[:30]}"


class ChatRoomMembership(models.Model):
    """ChatRoom の参加者（グループ・授業・新歓で共用）。

    新歓チャットでは OrganizationMember とは独立する。参加しても団体所属にはならない。
    """

    class Role(models.TextChoices):
        OWNER = "owner", "管理者"
        MEMBER = "member", "メンバー"

    room = models.ForeignKey(
        ChatRoom,
        on_delete=models.CASCADE,
        related_name="memberships",
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="chat_memberships",
    )
    role = models.CharField(
        max_length=10,
        choices=Role.choices,
        default=Role.MEMBER,
    )
    joined_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["room", "user"],
                name="unique_chat_room_membership",
            )
        ]
        ordering = ["-joined_at"]

    def __str__(self) -> str:
        return f"{self.user_id} in room {self.room_id} ({self.role})"


class ChatRoomInvitation(models.Model):
    """チャット招待（承認制）。グループDMと新歓チャットで同じ行を使う。

    pending の間はメンバーではない。accepted で ChatRoomMembership を作成する。
    グループDMは declined 後に同一 (room, invitee) を pending へ戻せる。
    新歓チャットの辞退はクールダウンをサービス層で扱う。cancelled は管理者取消。
    操作APIは room.kind で分離し、グループDM用URLから新歓招待は扱わない。
    """

    class Status(models.TextChoices):
        PENDING = "pending", "招待中"
        ACCEPTED = "accepted", "参加済み"
        DECLINED = "declined", "辞退"
        CANCELLED = "cancelled", "取消"

    room = models.ForeignKey(
        ChatRoom,
        on_delete=models.CASCADE,
        related_name="invitations",
    )
    inviter = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="chat_invitations_sent",
    )
    invitee = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="chat_invitations_received",
    )
    status = models.CharField(
        max_length=16,
        choices=Status.choices,
        default=Status.PENDING,
        db_index=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    responded_at = models.DateTimeField(null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["room", "invitee"],
                name="unique_chat_room_invitation_per_invitee",
            ),
            models.CheckConstraint(
                condition=~models.Q(inviter=models.F("invitee")),
                name="chat_room_invitation_no_self",
            ),
        ]
        ordering = ["-updated_at"]

    def __str__(self) -> str:
        return f"invite room={self.room_id} → {self.invitee_id} ({self.status})"


class ChatMessage(models.Model):
    """グループ／授業／新歓チャット用のメッセージ。"""

    room = models.ForeignKey(
        ChatRoom,
        on_delete=models.CASCADE,
        related_name="chat_messages",
    )
    sender = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="chat_messages_sent",
    )
    body = models.TextField(max_length=500)
    reply_to = models.ForeignKey(
        "self",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="replies",
        verbose_name="返信先",
    )
    is_hidden = models.BooleanField(
        "非表示",
        default=False,
        db_index=True,
        help_text="運営モデレーションによりチャット上をプレースホルダ表示にする。元本文は DB に残す。",
    )
    removed_at = models.DateTimeField(
        "運営削除日時",
        null=True,
        blank=True,
        db_index=True,
        help_text="運営が非表示にした日時。",
    )
    removed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="chat_messages_removed",
        help_text="運営削除を実行したスタッフ。",
    )
    removal_reason = models.CharField(
        "運営内部用の削除理由",
        max_length=200,
        blank=True,
        help_text="一般ユーザーには出さない。",
    )
    deleted_at = models.DateTimeField(
        "ユーザー削除日時",
        null=True,
        blank=True,
        db_index=True,
        help_text="送信者によるソフト削除。モデレーションの is_hidden とは別。",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]

    def __str__(self) -> str:
        return f"{self.sender}: {self.body[:30]}"

    @property
    def is_deleted_by_author(self) -> bool:
        return self.deleted_at is not None

    @property
    def is_removed_by_staff(self) -> bool:
        return bool(self.is_hidden)

    @property
    def public_display_body(self) -> str:
        """一般ユーザー向け本文。運営削除時は元本文を返さない。"""
        if self.is_hidden:
            return "このメッセージは運営により削除されました。"
        if self.deleted_at:
            return "このメッセージは削除されました"
        return self.body or ""


class ChatMessageModerationAppeal(models.Model):
    """運営削除されたグループ/授業トークメッセージへの異議申し立て。"""

    class Status(models.TextChoices):
        PENDING = "pending", "確認中"
        ACCEPTED = "accepted", "認容（復元）"
        REJECTED = "rejected", "却下"

    message = models.ForeignKey(
        ChatMessage,
        on_delete=models.CASCADE,
        related_name="moderation_appeals",
        verbose_name="対象メッセージ",
    )
    appellant = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="chat_message_moderation_appeals",
        verbose_name="申立人",
    )
    explanation = models.TextField(max_length=1000, verbose_name="申立理由")
    status = models.CharField(
        max_length=16,
        choices=Status.choices,
        default=Status.PENDING,
        db_index=True,
        verbose_name="状態",
    )
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="申立日時")
    reviewed_at = models.DateTimeField(
        null=True,
        blank=True,
        verbose_name="審査日時",
    )
    reviewer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="chat_message_appeals_reviewed",
        verbose_name="審査者",
    )
    review_note = models.TextField(blank=True, verbose_name="運営メモ")

    class Meta:
        ordering = ["-created_at"]
        verbose_name = "チャットメッセージ異議申し立て"
        verbose_name_plural = "チャットメッセージ異議申し立て"
        constraints = [
            models.UniqueConstraint(
                fields=["message", "appellant"],
                condition=models.Q(status="pending"),
                name="uniq_pending_chatmsg_moderation_appeal",
            ),
        ]

    def __str__(self) -> str:
        return f"appeal #{self.pk} message={self.message_id} {self.status}"


class ChatReadState(models.Model):
    """グループチャットの既読位置（ユーザー単位）。"""

    room = models.ForeignKey(
        ChatRoom,
        on_delete=models.CASCADE,
        related_name="chat_read_states",
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="chat_read_states",
    )
    last_read_message_id = models.PositiveIntegerField(default=0)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["room", "user"],
                name="unique_chat_read_state_per_user_room",
            )
        ]

    def __str__(self) -> str:
        return f"ChatRead {self.user_id} @ room {self.room_id}"


class UserDirectMessageRoom(models.Model):
    """ユーザー同士の1対1 DM ルーム（商品とは無関係）。"""

    user_a = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="dm_rooms_as_user_a",
    )
    user_b = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="dm_rooms_as_user_b",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["user_a", "user_b"],
                name="unique_user_dm_room_pair",
            ),
            models.CheckConstraint(
                condition=models.Q(user_a_id__lt=models.F("user_b_id")),
                name="dm_room_ordered_user_ids",
            ),
        ]

    def __str__(self) -> str:
        return f"DM: {self.user_a.username} ↔ {self.user_b.username}"

    def involves_user(self, user) -> bool:
        return user.id in (self.user_a_id, self.user_b_id)

    def other_user(self, user):
        if self.user_a_id == user.id:
            return self.user_b
        if self.user_b_id == user.id:
            return self.user_a
        return None


class UserDirectMessageReadState(models.Model):
    """DMルームごとの既読位置（ユーザー単位）。"""

    room = models.ForeignKey(
        UserDirectMessageRoom,
        on_delete=models.CASCADE,
        related_name="read_states",
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="dm_read_states",
    )
    last_read_message_id = models.PositiveIntegerField(default=0)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["room", "user"],
                name="unique_dm_read_state_per_user_room",
            )
        ]

    def __str__(self) -> str:
        return f"DM read {self.user_id} @ room {self.room_id}"


class UserDirectMessage(models.Model):
    class MessageKind(models.TextChoices):
        TEXT = "text", "テキスト"
        SHARE = "share", "シェア"

    class ShareTargetType(models.TextChoices):
        TIMELINE = "timeline", "タイムライン"
        FLEA = "flea", "フリマ"

    room = models.ForeignKey(
        UserDirectMessageRoom,
        on_delete=models.CASCADE,
        related_name="messages",
    )
    sender = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="direct_messages_sent",
    )
    body = models.TextField(max_length=500)
    message_kind = models.CharField(
        max_length=16,
        choices=MessageKind.choices,
        default=MessageKind.TEXT,
        db_index=True,
    )
    share_target_type = models.CharField(
        max_length=16,
        blank=True,
        default="",
    )
    share_target_id = models.PositiveIntegerField(null=True, blank=True)
    is_read = models.BooleanField(
        default=False,
        help_text="1対1 DM では相手が既読にしたか。グループ化時は ReadReceipt 等へ移行予定。",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]
        constraints = [
            models.CheckConstraint(
                condition=(
                    models.Q(message_kind="text")
                    | (
                        models.Q(message_kind="share")
                        & models.Q(share_target_type__in=["timeline", "flea"])
                        & models.Q(share_target_id__isnull=False)
                    )
                ),
                name="dm_share_target_required",
            )
        ]

    def __str__(self) -> str:
        return f"{self.sender}: {self.body[:30]}"


class UserDirectMessageRequest(models.Model):
    """
    フォロー外ユーザーからの DM をメッセージリクエストとして扱う。

    pending の間は受信者の通常 DM 一覧に出さない。
    accepted で通常 DM に昇格。declined は一覧から外し、再送で pending に戻せる。
    """

    class Status(models.TextChoices):
        PENDING = "pending", "リクエスト中"
        ACCEPTED = "accepted", "承認済み"
        DECLINED = "declined", "拒否"

    room = models.ForeignKey(
        UserDirectMessageRoom,
        on_delete=models.CASCADE,
        related_name="message_requests",
    )
    from_user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="dm_requests_sent",
    )
    to_user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="dm_requests_received",
    )
    status = models.CharField(
        max_length=16,
        choices=Status.choices,
        default=Status.PENDING,
        db_index=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    responded_at = models.DateTimeField(null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["room", "to_user"],
                name="unique_dm_request_per_room_recipient",
            ),
            models.CheckConstraint(
                condition=~models.Q(from_user=models.F("to_user")),
                name="dm_request_no_self",
            ),
        ]
        ordering = ["-updated_at"]

    def __str__(self) -> str:
        return f"dm_request {self.from_user_id}→{self.to_user_id} ({self.status})"


class CourseThread(models.Model):
    course_name = models.CharField(
        max_length=120, blank=True, null=True, verbose_name="授業名"
    )
    professor_name = models.CharField(
        max_length=120, blank=True, null=True, verbose_name="教授名"
    )
    faculty = models.CharField(max_length=50, choices=FACULTY_CHOICES, blank=True)
    description = models.CharField(max_length=300, blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        related_name="created_threads",
        null=True,
        blank=True,
    )
    tip_total = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    last_activity = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-last_activity"]

    def __str__(self) -> str:
        return self.course_name or f"スレッド #{self.pk}"


class ThreadPost(models.Model):
    thread = models.ForeignKey(
        CourseThread, on_delete=models.CASCADE, related_name="posts"
    )
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="thread_posts",
    )
    body = models.TextField(max_length=1000)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        label = self.thread.course_name or "授業タグなし"
        return f"{label}: {self.body[:40]}"


class ThreadTip(models.Model):
    thread = models.ForeignKey(
        CourseThread, on_delete=models.CASCADE, related_name="tips"
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="thread_tips",
    )
    amount = models.PositiveIntegerField(default=1)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class TimelinePost(models.Model):
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        related_name="timeline_posts",
        null=True,
        blank=True,
        help_text="操作した個人User。団体投稿でも公開表示には使わない。",
    )
    organization = models.ForeignKey(
        "Organization",
        on_delete=models.PROTECT,
        related_name="timeline_posts",
        null=True,
        blank=True,
        verbose_name="投稿主体の団体",
        help_text="設定時は団体名義投稿。null は個人投稿。団体削除では投稿を残すため PROTECT。",
    )

    class OrganizationVisibility(models.TextChoices):
        PUBLIC = "public", "公開"
        DRAFT = "draft", "下書き"
        UNLISTED = "unlisted", "非公開"

    organization_visibility = models.CharField(
        max_length=16,
        choices=OrganizationVisibility.choices,
        default=OrganizationVisibility.UNLISTED,
        db_default=OrganizationVisibility.UNLISTED,
        verbose_name="団体投稿の公開状態",
        help_text=(
            "個人投稿では無視する。既存団体投稿は unlisted のまま一般公開しない。"
            "public は一般タイムライン・検索・団体プロフィールに出す。"
            "draft は管理者のみ。"
        ),
    )
    quoted_post = models.ForeignKey(
        "self",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="quotes",
        verbose_name="リポスト元投稿",
    )
    shared_organization_event = models.ForeignKey(
        "OrganizationEvent",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="timeline_share_posts",
        verbose_name="共有した団体イベント",
        help_text="団体名義のタイムライン共有。本文は紹介文、カードはイベントを都度参照する。",
    )
    body = models.CharField(max_length=280)
    course_name = models.CharField(
        max_length=120, blank=True, null=True, verbose_name="授業名"
    )
    professor_name = models.CharField(
        max_length=120, blank=True, null=True, verbose_name="教授名"
    )
    faculty = models.CharField(max_length=50, choices=FACULTY_CHOICES, blank=True)
    image = models.ImageField(
        upload_to="post_images/",
        blank=True,
        null=True,
        verbose_name="画像",
    )
    like_count = models.PositiveIntegerField(default=0, db_default=0)
    view_count = models.PositiveIntegerField(default=0, db_default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    is_removed = models.BooleanField("運営削除", default=False, db_index=True)
    removed_at = models.DateTimeField("削除日時", null=True, blank=True)
    removed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        related_name="removed_timeline_posts",
        null=True,
        blank=True,
    )

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(
                fields=["organization", "organization_visibility"],
                name="app_tlpost_org_vis_idx",
            ),
        ]

    def __str__(self) -> str:
        if self.course_name:
            return f"{self.course_name}: {self.body[:40]}"
        return self.body[:40]

    @property
    def has_course_info(self) -> bool:
        return bool(self.course_name or self.professor_name or self.faculty)


class Community(models.Model):
  class Category(models.TextChoices):
    FACULTY = "faculty", "学部"
    COURSE = "course", "授業・ゼミ"
    GENERAL = "general", "総合"

  slug = models.SlugField(max_length=80, unique=True)
  name = models.CharField(max_length=100)
  description = models.CharField(max_length=300, blank=True)
  category = models.CharField(
    max_length=20,
    choices=Category.choices,
    default=Category.GENERAL,
  )
  faculty = models.CharField(max_length=50, choices=FACULTY_CHOICES, blank=True)
  latest_thread_title = models.CharField(max_length=120, blank=True)
  latest_thread_preview = models.CharField(max_length=200, blank=True)
  latest_activity_at = models.DateTimeField(null=True, blank=True)
  is_active = models.BooleanField(default=True, db_index=True)
  is_official = models.BooleanField(
      default=False,
      verbose_name="公式コミュニティ",
      help_text="WASEWASE運営が認証したコミュニティとして表示します。大学公認を意味しません。",
  )
  sort_order = models.PositiveIntegerField(default=0)
  created_at = models.DateTimeField(auto_now_add=True)
  updated_at = models.DateTimeField(auto_now=True)

  class Meta:
    ordering = ["sort_order", "name"]
    verbose_name = "コミュニティ掲示板"
    verbose_name_plural = "コミュニティ掲示板"

  def __str__(self) -> str:
    return self.name


class CommunityThread(models.Model):
    community = models.ForeignKey(
        Community,
        on_delete=models.CASCADE,
        related_name="threads",
    )
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="community_threads",
    )
    title = models.CharField(max_length=120)
    body = models.TextField(max_length=2000)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    is_removed = models.BooleanField(default=False, db_index=True)

    class Meta:
        ordering = ["-created_at"]
        verbose_name = "コミュニティスレッド"
        verbose_name_plural = "コミュニティスレッド"

    def __str__(self) -> str:
        return self.title


class CommunityThreadReply(models.Model):
    thread = models.ForeignKey(
        CommunityThread,
        on_delete=models.CASCADE,
        related_name="replies",
    )
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="community_thread_replies",
    )
    body = models.TextField(max_length=2000)
    reply_to = models.ForeignKey(
        "self",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="child_replies",
        verbose_name="返信先",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    is_removed = models.BooleanField(default=False, db_index=True)

    class Meta:
        ordering = ["created_at"]
        verbose_name = "コミュニティスレッド返信"
        verbose_name_plural = "コミュニティスレッド返信"

    def __str__(self) -> str:
        return self.body[:40]


class CommunityThreadParticipant(models.Model):
    """スレッド内だけの匿名番号。一般APIには user FK を出さない。"""

    thread = models.ForeignKey(
        CommunityThread,
        on_delete=models.CASCADE,
        related_name="participants",
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="community_thread_participations",
    )
    anonymous_number = models.PositiveIntegerField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["thread", "user"],
                condition=models.Q(user__isnull=False),
                name="uniq_community_thread_participant_user",
            ),
            models.UniqueConstraint(
                fields=["thread", "anonymous_number"],
                name="uniq_community_thread_participant_number",
            ),
        ]
        verbose_name = "コミュニティスレッド参加者番号"
        verbose_name_plural = "コミュニティスレッド参加者番号"

    def __str__(self) -> str:
        return f"thread={self.thread_id} user={self.user_id} #{self.anonymous_number}"


class TimelineLike(models.Model):
    timeline_post = models.ForeignKey(
        TimelinePost, on_delete=models.CASCADE, related_name="likes"
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="timeline_likes",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["timeline_post", "user"],
                name="unique_timeline_like_per_user",
            ),
        ]


class Organization(models.Model):
    """学生団体。個人 User とは独立し、管理者は OrganizationMember で紐付ける。"""

    class Status(models.TextChoices):
        DRAFT = "draft", "下書き"
        ACTIVE = "active", "利用可能"
        SUSPENDED = "suspended", "利用停止"

    class Category(models.TextChoices):
        CIRCLE = "circle", "サークル"
        STUDENT_GROUP = "student_group", "学生団体"
        COMMITTEE = "committee", "委員会・実行委員会"
        PROJECT = "project", "プロジェクト"
        OTHER = "other", "その他"

    name = models.CharField("団体名", max_length=100)
    slug = models.SlugField(
        "識別子",
        max_length=80,
        unique=True,
        help_text="URL 等で使う一意な識別子。公開後は原則変更しません。",
    )
    description = models.TextField("団体説明", blank=True)
    avatar = models.ImageField(
        "団体アイコン",
        upload_to="organization_avatars/",
        blank=True,
        null=True,
    )
    category = models.CharField(
        "カテゴリ",
        max_length=20,
        choices=Category.choices,
        default=Category.OTHER,
        db_index=True,
    )
    instagram_url = models.URLField("Instagram URL", blank=True, default="")
    website_url = models.URLField("Webサイト URL", blank=True, default="")
    status = models.CharField(
        "状態",
        max_length=16,
        choices=Status.choices,
        default=Status.DRAFT,
        db_index=True,
        help_text="draft=未公開の作成途中、active=利用可能、suspended=利用停止。",
    )
    is_listed = models.BooleanField(
        "一覧・検索に表示する",
        default=False,
        db_index=True,
        help_text="false のときは一覧・検索に出しません。status とは独立です。",
    )
    is_verified = models.BooleanField(
        "運営確認済み団体",
        default=False,
        db_index=True,
        help_text=(
            "WASEWASE運営が確認した学生団体として扱います。"
            "個人アカウントの運営認証バッジ、コミュニティ掲示板の公式認証、"
            "大学公認を意味しません。"
        ),
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "学生団体"
        verbose_name_plural = "学生団体"
        ordering = ["name"]
        constraints = [
            models.UniqueConstraint(
                Lower("slug"),
                name="app_organization_slug_lower_uniq",
            ),
            models.CheckConstraint(
                condition=models.Q(status__in=["draft", "active", "suspended"]),
                name="app_organization_status_valid",
            ),
        ]
        indexes = [
            models.Index(fields=["status", "is_listed"]),
        ]

    def __str__(self) -> str:
        return self.name

    def save(self, *args, **kwargs):
        if self.slug:
            self.slug = str(self.slug).strip().lower()
        super().save(*args, **kwargs)


class OrganizationMemberQuerySet(models.QuerySet):
    def delete(self):
        from .organization_services import assert_queryset_delete_keeps_owner

        assert_queryset_delete_keeps_owner(self)
        return super().delete()

    def update(self, **kwargs):
        from .organization_services import assert_queryset_role_update_keeps_owner

        assert_queryset_role_update_keeps_owner(self, kwargs)
        return super().update(**kwargs)


class OrganizationMember(models.Model):
    """学生団体の管理者（将来の一般メンバーも同じテーブルで扱う）。"""

    class Role(models.TextChoices):
        OWNER = "owner", "代表管理者"
        ADMIN = "admin", "管理者"
        MEMBER = "member", "メンバー"

    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name="memberships",
        verbose_name="団体",
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="organization_memberships",
        verbose_name="ユーザー",
        help_text="個人アカウント。退会時は所属行のみ消え、団体本体は残します。",
    )
    role = models.CharField(
        "役割",
        max_length=16,
        choices=Role.choices,
        default=Role.ADMIN,
        db_index=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)

    objects = OrganizationMemberQuerySet.as_manager()

    class Meta:
        verbose_name = "学生団体メンバー"
        verbose_name_plural = "学生団体メンバー"
        ordering = ["created_at", "pk"]
        constraints = [
            models.UniqueConstraint(
                fields=["organization", "user"],
                name="uniq_organization_member_user",
            ),
            models.CheckConstraint(
                condition=models.Q(role__in=["owner", "admin", "member"]),
                name="app_organization_member_role_valid",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.user_id} in org {self.organization_id} ({self.role})"

    def save(self, *args, **kwargs):
        if self.pk and self.role != self.Role.OWNER:
            from .organization_services import assert_can_change_organization_member_role

            assert_can_change_organization_member_role(self, self.role)
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        from .organization_services import assert_can_remove_organization_member

        assert_can_remove_organization_member(self)
        return super().delete(*args, **kwargs)


class ProfileLink(models.Model):
    """個人・団体プロフィールの外部リンク。owner は user か organization のどちらか一方。"""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="profile_links",
        verbose_name="ユーザー",
        null=True,
        blank=True,
    )
    organization = models.ForeignKey(
        "Organization",
        on_delete=models.CASCADE,
        related_name="profile_links",
        verbose_name="団体",
        null=True,
        blank=True,
    )
    title = models.CharField("表示名", max_length=40, blank=True, default="")
    url = models.URLField("URL", max_length=200)
    position = models.PositiveSmallIntegerField("表示順", default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "プロフィールリンク"
        verbose_name_plural = "プロフィールリンク"
        ordering = ["position", "pk"]
        constraints = [
            models.CheckConstraint(
                condition=(
                    models.Q(user_id__isnull=False, organization_id__isnull=True)
                    | models.Q(user_id__isnull=True, organization_id__isnull=False)
                ),
                name="app_profilelink_owner_xor",
            ),
            models.UniqueConstraint(
                fields=["user", "position"],
                condition=models.Q(user_id__isnull=False),
                name="app_profilelink_user_pos_uniq",
            ),
            models.UniqueConstraint(
                fields=["organization", "position"],
                condition=models.Q(organization_id__isnull=False),
                name="app_profilelink_org_pos_uniq",
            ),
        ]

    def __str__(self) -> str:
        owner = self.user_id or self.organization_id
        return f"{self.title or self.url} ({owner})"


class OrganizationRecruitingChat(models.Model):
    """学生団体の団体チャット設定。実体の会話は ChatRoom(kind=recruiting) を再利用する。

    参加者は ChatRoomMembership。OrganizationMember にはしない。
    団体管理者であることと、個別チャットの参加者であることは別。
    """

    class JoinMode(models.TextChoices):
        OPEN = "open", "自由参加"
        APPROVAL = "approval", "承認制"
        INVITE = "invite", "招待制"

    class ListingStatus(models.TextChoices):
        OPEN = "open", "募集中"
        CLOSED = "closed", "募集停止"

    class Visibility(models.TextChoices):
        PUBLIC = "public", "公開"
        PRIVATE = "private", "非公開"

    class PostingMode(models.TextChoices):
        ALL = "all", "全参加者が送信可"
        ADMINS = "admins", "管理者のみ送信可"

    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name="recruiting_chats",
        verbose_name="団体",
    )
    room = models.OneToOneField(
        ChatRoom,
        on_delete=models.CASCADE,
        related_name="organization_recruiting_chat",
        verbose_name="チャットルーム",
        help_text="kind=recruiting の ChatRoom。グループ／授業／商品チャットとは分離する。",
    )
    name = models.CharField("チャット名", max_length=120)
    description = models.TextField("説明", blank=True, default="")
    join_mode = models.CharField(
        "参加方式",
        max_length=16,
        choices=JoinMode.choices,
        default=JoinMode.OPEN,
        db_index=True,
    )
    listing_status = models.CharField(
        "募集状態",
        max_length=16,
        choices=ListingStatus.choices,
        default=ListingStatus.OPEN,
        db_index=True,
    )
    visibility = models.CharField(
        "公開範囲",
        max_length=16,
        choices=Visibility.choices,
        default=Visibility.PUBLIC,
        db_index=True,
    )
    posting_mode = models.CharField(
        "投稿権限",
        max_length=16,
        choices=PostingMode.choices,
        default=PostingMode.ALL,
        db_index=True,
    )
    is_active = models.BooleanField(
        "有効な団体チャット",
        default=True,
        db_index=True,
        help_text="False はアーカイブ。メッセージと参加者は残す。",
    )
    pinned_message = models.ForeignKey(
        "ChatMessage",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="pinned_organization_chats",
        verbose_name="固定メッセージ",
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="organization_recruiting_chats_created",
        verbose_name="作成者",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "団体チャット"
        verbose_name_plural = "団体チャット"
        ordering = ["-updated_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(join_mode__in=["open", "approval", "invite"]),
                name="app_recruiting_chat_join_mode_valid",
            ),
            models.CheckConstraint(
                condition=models.Q(listing_status__in=["open", "closed"]),
                name="app_recruiting_chat_listing_valid",
            ),
            models.CheckConstraint(
                condition=models.Q(visibility__in=["public", "private"]),
                name="app_recruiting_chat_visibility_valid",
            ),
            models.CheckConstraint(
                condition=models.Q(posting_mode__in=["all", "admins"]),
                name="app_recruiting_chat_posting_mode_valid",
            ),
        ]
        indexes = [
            models.Index(fields=["organization", "is_active"]),
            models.Index(
                fields=["organization", "visibility", "is_active"],
                name="app_organiz_organiz_vis_idx",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.name} ({self.organization_id})"


class OrganizationChatShare(models.Model):
    """団体チャットへ共有したイベント／抽選カード。"""

    class ShareType(models.TextChoices):
        EVENT = "org_event", "イベント"
        LOTTERY = "org_event_lottery", "抽選結果"

    event = models.ForeignKey(
        "OrganizationEvent",
        on_delete=models.CASCADE,
        related_name="chat_shares",
        verbose_name="イベント",
    )
    recruiting_chat = models.ForeignKey(
        OrganizationRecruitingChat,
        on_delete=models.CASCADE,
        related_name="shares",
        verbose_name="団体チャット",
    )
    message = models.OneToOneField(
        "ChatMessage",
        on_delete=models.CASCADE,
        related_name="organization_chat_share",
        verbose_name="共有メッセージ",
    )
    share_type = models.CharField(
        "共有種別",
        max_length=32,
        choices=ShareType.choices,
        db_index=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "団体チャット共有"
        verbose_name_plural = "団体チャット共有"
        constraints = [
            models.UniqueConstraint(
                fields=["event", "recruiting_chat", "share_type"],
                name="uniq_org_chat_share_event_chat_type",
            ),
            models.CheckConstraint(
                condition=models.Q(
                    share_type__in=["org_event", "org_event_lottery"]
                ),
                name="app_org_chat_share_type_valid",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.share_type} event={self.event_id} chat={self.recruiting_chat_id}"


class OrganizationRecruitingChatApplication(models.Model):
    """新歓チャットへの参加申請。1チャット×1ユーザーで1行を更新する。"""

    class Status(models.TextChoices):
        PENDING = "pending", "承認待ち"
        APPROVED = "approved", "承認済み"
        REJECTED = "rejected", "拒否"
        WITHDRAWN = "withdrawn", "退出・除外"

    recruiting_chat = models.ForeignKey(
        OrganizationRecruitingChat,
        on_delete=models.CASCADE,
        related_name="applications",
        verbose_name="新歓チャット",
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="recruiting_chat_applications",
        verbose_name="申請者",
    )
    status = models.CharField(
        "申請状態",
        max_length=16,
        choices=Status.choices,
        default=Status.PENDING,
        db_index=True,
    )
    created_at = models.DateTimeField("申請日時", auto_now_add=True)
    reviewed_at = models.DateTimeField("審査日時", null=True, blank=True)
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="recruiting_chat_reviews",
        verbose_name="審査者",
    )
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "新歓チャット参加申請"
        verbose_name_plural = "新歓チャット参加申請"
        ordering = ["-updated_at", "-pk"]
        constraints = [
            models.UniqueConstraint(
                fields=["recruiting_chat", "user"],
                name="uniq_recruiting_chat_application_user",
            ),
            models.CheckConstraint(
                condition=models.Q(
                    status__in=["pending", "approved", "rejected", "withdrawn"]
                ),
                name="app_recruiting_app_status_valid",
            ),
        ]
        indexes = [
            models.Index(fields=["recruiting_chat", "status"]),
        ]

    def __str__(self) -> str:
        return (
            f"recruiting chat={self.recruiting_chat_id} "
            f"user={self.user_id} ({self.status})"
        )


class OrganizationEvent(models.Model):
    """学生団体の新歓イベント。個人カレンダー CalendarEvent とは別物。"""

    class Status(models.TextChoices):
        DRAFT = "draft", "下書き"
        PUBLISHED = "published", "公開"
        CANCELLED = "cancelled", "中止"

    class SignupMode(models.TextChoices):
        REGISTRATION = "registration", "参加申込あり"
        ANNOUNCEMENT = "announcement", "告知のみ"

    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name="events",
        verbose_name="団体",
    )
    title = models.CharField("イベント名", max_length=120)
    description = models.TextField("説明", blank=True, default="")
    starts_at = models.DateTimeField("開始日時", db_index=True)
    ends_at = models.DateTimeField("終了日時")
    venue_name = models.CharField("会場名", max_length=120)
    venue_address = models.CharField(
        "会場住所",
        max_length=200,
        blank=True,
        default="",
    )
    registration_deadline = models.DateTimeField(
        "申込締切",
        null=True,
        blank=True,
    )
    status = models.CharField(
        "公開状態",
        max_length=16,
        choices=Status.choices,
        default=Status.DRAFT,
        db_index=True,
    )
    registration_open = models.BooleanField(
        "申込受付中",
        default=True,
        db_index=True,
    )
    signup_mode = models.CharField(
        "申込方式",
        max_length=16,
        choices=SignupMode.choices,
        default=SignupMode.REGISTRATION,
        db_default=SignupMode.REGISTRATION,
        db_index=True,
        help_text="既存イベントは参加申込あり。告知のみでは申込・抽選を使わない。",
    )
    image = models.ImageField(
        "イベント画像",
        upload_to="event_images/",
        blank=True,
        null=True,
        help_text="任意。通常投稿と同じストレージ・検証を使う。",
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="organization_events_created",
        verbose_name="作成者",
    )
    deleted_at = models.DateTimeField(
        "削除日時",
        null=True,
        blank=True,
        db_index=True,
        help_text="ソフト削除。公開一覧からは外す。",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "新歓イベント"
        verbose_name_plural = "新歓イベント"
        ordering = ["starts_at", "pk"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(status__in=["draft", "published", "cancelled"]),
                name="app_org_event_status_valid",
            ),
            models.CheckConstraint(
                condition=models.Q(
                    signup_mode__in=["registration", "announcement"]
                ),
                name="app_org_event_signup_mode_valid",
            ),
            models.CheckConstraint(
                condition=models.Q(ends_at__gt=models.F("starts_at")),
                name="app_org_event_ends_after_starts",
            ),
        ]
        indexes = [
            models.Index(fields=["organization", "status", "starts_at"]),
            models.Index(fields=["organization", "deleted_at", "starts_at"]),
        ]

    def __str__(self) -> str:
        return f"{self.title} ({self.organization_id})"


class OrganizationEventRegistration(models.Model):
    """新歓イベントへの参加申込。1イベント×1ユーザーで1行を更新する。"""

    class Status(models.TextChoices):
        REGISTERED = "registered", "申込済み"
        CANCELLED = "cancelled", "取消"

    event = models.ForeignKey(
        OrganizationEvent,
        on_delete=models.CASCADE,
        related_name="registrations",
        verbose_name="イベント",
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="organization_event_registrations",
        verbose_name="申込者",
    )
    status = models.CharField(
        "申込状態",
        max_length=16,
        choices=Status.choices,
        default=Status.REGISTERED,
        db_index=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "新歓イベント申込"
        verbose_name_plural = "新歓イベント申込"
        ordering = ["-updated_at", "-pk"]
        constraints = [
            models.UniqueConstraint(
                fields=["event", "user"],
                name="uniq_organization_event_registration_user",
            ),
            models.CheckConstraint(
                condition=models.Q(status__in=["registered", "cancelled"]),
                name="app_org_event_reg_status_valid",
            ),
        ]
        indexes = [
            models.Index(fields=["event", "status"]),
            models.Index(fields=["user", "status"]),
        ]

    def __str__(self) -> str:
        return f"event={self.event_id} user={self.user_id} ({self.status})"


class OrganizationEventLottery(models.Model):
    """新歓イベントの確定抽選。1イベントにつき1回のみ。"""

    class Status(models.TextChoices):
        COMPLETED = "completed", "確定"

    event = models.OneToOneField(
        OrganizationEvent,
        on_delete=models.CASCADE,
        related_name="lottery",
        verbose_name="イベント",
    )
    executed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="organization_event_lotteries_executed",
        verbose_name="実行者",
    )
    status = models.CharField(
        "状態",
        max_length=16,
        choices=Status.choices,
        default=Status.COMPLETED,
        db_index=True,
    )
    applicant_count = models.PositiveIntegerField("申込者数")
    eligible_count = models.PositiveIntegerField("抽選対象者数")
    excluded_count = models.PositiveIntegerField("除外者数")
    winner_count = models.PositiveIntegerField("当選人数")
    executed_at = models.DateTimeField("抽選日時", auto_now_add=True, db_index=True)
    shared_at = models.DateTimeField("共有日時", null=True, blank=True)
    shared_message = models.OneToOneField(
        "ChatMessage",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="organization_event_lottery_share",
        verbose_name="共有メッセージ",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "新歓イベント抽選"
        verbose_name_plural = "新歓イベント抽選"
        constraints = [
            models.CheckConstraint(
                condition=models.Q(status__in=["completed"]),
                name="app_org_event_lottery_status_valid",
            ),
            models.CheckConstraint(
                condition=models.Q(winner_count__lte=models.F("eligible_count")),
                name="app_org_event_lottery_winner_lte_eligible",
            ),
            models.CheckConstraint(
                condition=models.Q(
                    excluded_count=models.F("applicant_count")
                    - models.F("eligible_count")
                ),
                name="app_org_event_lottery_excluded_matches",
            ),
        ]
        indexes = [
            models.Index(fields=["executed_at"]),
        ]

    def __str__(self) -> str:
        return f"lottery event={self.event_id} winners={self.winner_count}"


class OrganizationEventLotteryEntry(models.Model):
    """抽選時点の対象者スナップショット。当選・落選・除外は変更しない。"""

    class Result(models.TextChoices):
        SELECTED = "selected", "当選"
        NOT_SELECTED = "not_selected", "落選"
        EXCLUDED = "excluded", "対象外"

    lottery = models.ForeignKey(
        OrganizationEventLottery,
        on_delete=models.CASCADE,
        related_name="entries",
        verbose_name="抽選",
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="organization_event_lottery_entries",
        verbose_name="ユーザー",
    )
    result = models.CharField(
        "結果",
        max_length=16,
        choices=Result.choices,
        db_index=True,
    )
    exclusion_note = models.CharField(
        "除外備考",
        max_length=100,
        blank=True,
        default="",
    )
    display_name_snapshot = models.CharField("表示名スナップショット", max_length=120)
    username_snapshot = models.CharField(
        "ユーザー名スナップショット",
        max_length=150,
        blank=True,
        default="",
    )
    avatar_url_snapshot = models.CharField(
        "アバタースナップショット",
        max_length=500,
        blank=True,
        default="",
    )
    initial_snapshot = models.CharField(
        "イニシャルスナップショット",
        max_length=8,
        blank=True,
        default="",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "新歓イベント抽選結果"
        verbose_name_plural = "新歓イベント抽選結果"
        constraints = [
            models.UniqueConstraint(
                fields=["lottery", "user"],
                condition=models.Q(user__isnull=False),
                name="uniq_organization_event_lottery_user",
            ),
            models.CheckConstraint(
                condition=models.Q(
                    result__in=["selected", "not_selected", "excluded"]
                ),
                name="app_org_event_lottery_entry_result_valid",
            ),
        ]
        indexes = [
            models.Index(fields=["lottery", "result"]),
            models.Index(fields=["user", "result"]),
        ]

    def __str__(self) -> str:
        return f"lottery={self.lottery_id} user={self.user_id} ({self.result})"


class OrganizationChatEvent(models.Model):
    """団体チャット内部の出欠イベント。公開イベント・抽選とは別物。"""

    class Status(models.TextChoices):
        SCHEDULED = "scheduled", "開催予定"
        CANCELLED = "cancelled", "中止"

    recruiting_chat = models.ForeignKey(
        OrganizationRecruitingChat,
        on_delete=models.CASCADE,
        related_name="chat_events",
        verbose_name="団体チャット",
    )
    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name="chat_events",
        verbose_name="団体",
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_organization_chat_events",
        verbose_name="作成者",
    )
    title = models.CharField("タイトル", max_length=120)
    description = models.TextField("説明", blank=True, default="")
    starts_at = models.DateTimeField("開始日時", db_index=True)
    ends_at = models.DateTimeField("終了日時", null=True, blank=True)
    venue_name = models.CharField("会場", max_length=120, blank=True, default="")
    rsvp_deadline = models.DateTimeField("回答期限", null=True, blank=True)
    status = models.CharField(
        "状態",
        max_length=16,
        choices=Status.choices,
        default=Status.SCHEDULED,
        db_index=True,
    )
    announcement_message = models.OneToOneField(
        "ChatMessage",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="organization_chat_event",
        verbose_name="チャット掲載メッセージ",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "団体チャット内イベント"
        verbose_name_plural = "団体チャット内イベント"
        ordering = ["starts_at", "pk"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(status__in=["scheduled", "cancelled"]),
                name="app_org_chat_event_status_valid",
            ),
            models.CheckConstraint(
                condition=models.Q(ends_at__isnull=True)
                | models.Q(ends_at__gt=models.F("starts_at")),
                name="app_org_chat_event_ends_after_starts",
            ),
        ]
        indexes = [
            models.Index(fields=["recruiting_chat", "starts_at"]),
            models.Index(fields=["organization", "starts_at"]),
        ]

    def __str__(self) -> str:
        return f"{self.title} chat={self.recruiting_chat_id}"


class OrganizationChatEventRsvp(models.Model):
    """チャット内イベントの出欠。ユーザー×イベントで1行。"""

    class Answer(models.TextChoices):
        GOING = "going", "参加"
        NOT_GOING = "not_going", "不参加"
        MAYBE = "maybe", "未定"

    event = models.ForeignKey(
        OrganizationChatEvent,
        on_delete=models.CASCADE,
        related_name="rsvps",
        verbose_name="チャット内イベント",
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="organization_chat_event_rsvps",
        verbose_name="ユーザー",
    )
    answer = models.CharField(
        "回答",
        max_length=16,
        choices=Answer.choices,
        db_index=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "団体チャット内イベント出欠"
        verbose_name_plural = "団体チャット内イベント出欠"
        constraints = [
            models.UniqueConstraint(
                fields=["event", "user"],
                name="uniq_org_chat_event_rsvp_user",
            ),
            models.CheckConstraint(
                condition=models.Q(answer__in=["going", "not_going", "maybe"]),
                name="app_org_chat_event_rsvp_answer_valid",
            ),
        ]
        indexes = [
            models.Index(fields=["event", "answer"]),
            models.Index(fields=["user", "updated_at"]),
        ]

    def __str__(self) -> str:
        return f"event={self.event_id} user={self.user_id} ({self.answer})"




class SponsoredAd(models.Model):
    """手動運用のスポンサー／公式プロモーション。通常投稿・商品とは別モデル。"""

    class Kind(models.TextChoices):
        INTERNAL_PROMOTION = "internal_promotion", "公式プロモーション"
        SPONSORED = "sponsored", "外部スポンサー"

    kind = models.CharField(
        "種別",
        max_length=32,
        choices=Kind.choices,
        default=Kind.SPONSORED,
        db_index=True,
    )
    sponsor_name = models.CharField("スポンサー名", max_length=80)
    title = models.CharField("タイトル", max_length=120)
    description = models.TextField("説明", blank=True, default="")
    image = models.ImageField(
        "画像",
        upload_to="sponsor_ads/",
        blank=True,
        null=True,
        help_text="任意。カード用の横長画像を推奨。",
    )
    cta_url = models.URLField(
        "CTAリンク",
        max_length=500,
        help_text="外部リンクは HTTPS 必須。",
    )
    cta_label = models.CharField(
        "CTAラベル",
        max_length=40,
        default="詳しく見る",
        blank=False,
    )
    is_active = models.BooleanField(
        "公開中",
        default=False,
        db_index=True,
        help_text="OFF のあいだはどの掲載場所にも出さない。",
    )
    starts_at = models.DateTimeField("掲載開始", db_index=True)
    ends_at = models.DateTimeField("掲載終了", db_index=True)
    priority = models.PositiveSmallIntegerField(
        "優先度",
        default=100,
        help_text="小さいほど優先。同掲載場所で複数あるときの並び。",
    )
    admin_notes = models.TextField(
        "内部メモ",
        blank=True,
        default="",
        help_text="ユーザーには表示しない。",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "スポンサー広告"
        verbose_name_plural = "スポンサー広告"
        ordering = ["priority", "pk"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(
                    kind__in=["internal_promotion", "sponsored"]
                ),
                name="app_sponsor_ad_kind_valid",
            ),
            models.CheckConstraint(
                condition=models.Q(ends_at__gt=models.F("starts_at")),
                name="app_sponsor_ad_ends_after_starts",
            ),
        ]
        indexes = [
            models.Index(fields=["is_active", "starts_at", "ends_at"]),
        ]

    def __str__(self) -> str:
        return f"{self.sponsor_name}: {self.title}"

    def clean(self):
        from django.core.exceptions import ValidationError
        from urllib.parse import urlparse

        super().clean()
        raw = (self.cta_url or "").strip()
        if not raw:
            raise ValidationError({"cta_url": "CTAリンクは必須です。"})
        parsed = urlparse(raw)
        if parsed.scheme.lower() != "https":
            raise ValidationError(
                {"cta_url": "外部リンクは HTTPS（https://）である必要があります。"}
            )
        if not parsed.netloc:
            raise ValidationError({"cta_url": "有効な URL を入力してください。"})
        if self.starts_at and self.ends_at and self.ends_at <= self.starts_at:
            raise ValidationError({"ends_at": "終了日時は開始日時より後にしてください。"})

    @property
    def badge_label(self) -> str:
        if self.kind == self.Kind.INTERNAL_PROMOTION:
            return "公式からのお知らせ"
        return "スポンサー"


class SponsoredAdPlacement(models.Model):
    """広告×掲載場所。1広告を複数枠へ出せる。効果測定も枠単位。"""

    class Placement(models.TextChoices):
        HOME_FEED = "home_feed", "ホームフィード"
        DISCOVER_FEATURED = "discover_featured", "見つける・おすすめサービス"
        # 将来枠（今回 UI 未実装。識別子だけ予約）
        FLEA_BANNER = "flea_banner", "フリマバナー（将来）"
        COURSES_FEED = "courses_feed", "授業フィード（将来）"
        TIMETABLE = "timetable", "時間割（将来）"

    ad = models.ForeignKey(
        SponsoredAd,
        on_delete=models.CASCADE,
        related_name="placements",
        verbose_name="広告",
    )
    placement = models.CharField(
        "掲載場所",
        max_length=32,
        choices=Placement.choices,
        db_index=True,
    )
    is_enabled = models.BooleanField(
        "この枠で有効",
        default=True,
        db_index=True,
    )
    impression_count = models.PositiveIntegerField("表示回数", default=0)
    click_count = models.PositiveIntegerField("クリック数", default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "スポンサー広告の掲載枠"
        verbose_name_plural = "スポンサー広告の掲載枠"
        constraints = [
            models.UniqueConstraint(
                fields=["ad", "placement"],
                name="uniq_sponsor_ad_placement",
            ),
            models.CheckConstraint(
                condition=models.Q(
                    placement__in=[
                        "home_feed",
                        "discover_featured",
                        "flea_banner",
                        "courses_feed",
                        "timetable",
                    ]
                ),
                name="app_sponsor_ad_placement_valid",
            ),
        ]
        indexes = [
            models.Index(fields=["placement", "is_enabled"]),
        ]

    def __str__(self) -> str:
        return f"{self.ad_id}:{self.placement}"

class NativeRefreshToken(models.Model):
    """Opaque rotating refresh tokens for the native (Expo) client.

    Access JWTs are short-lived and not stored. Refresh secrets are hashed at rest.
    Reuse of a revoked token in the same family revokes the entire family.
    """

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="native_refresh_tokens",
    )
    # SHA-256 hex digest of the opaque refresh secret (never store plaintext).
    token_hash = models.CharField(max_length=64, unique=True, db_index=True)
    family_id = models.UUIDField(db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField(db_index=True)
    revoked_at = models.DateTimeField(null=True, blank=True, db_index=True)
    replaced_by = models.ForeignKey(
        "self",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="replaces",
    )
    user_agent = models.CharField(max_length=256, blank=True, default="")
    # Optional client-provided device label for account-switch UX (not push).
    device_label = models.CharField(max_length=64, blank=True, default="")

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["user", "family_id"], name="app_nativer_user_id_family_idx"),
            models.Index(fields=["user", "revoked_at"], name="app_nativer_user_id_revoke_idx"),
        ]

    def __str__(self) -> str:
        state = "revoked" if self.revoked_at else "active"
        return f"NativeRefreshToken(user={self.user_id}, {state})"

    @property
    def is_active(self) -> bool:
        from django.utils import timezone

        if self.revoked_at is not None:
            return False
        return self.expires_at > timezone.now()

