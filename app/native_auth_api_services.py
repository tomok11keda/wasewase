"""Native JWT auth business logic — no Django session login side effects."""

from __future__ import annotations

from typing import Any

import jwt
from django.contrib.auth.models import AbstractBaseUser
from django.http import HttpRequest

from .account_identity_services import authenticate_identifier
from .auth_api_services import serialize_me, _rate_limited
from .forms import EmailAuthenticationForm
from .models import User
from .native_jwt_services import (
    extract_bearer,
    issue_pending_token,
    issue_token_pair,
    native_jwt_enabled,
    revoke_refresh_token,
    revoke_user_refresh_tokens,
    rotate_refresh_token,
    user_from_access_token,
    RefreshError,
)
from .rate_limit_services import allow_login_rate_limit


def feature_disabled_payload() -> tuple[dict, int]:
    return (
        {
            "ok": False,
            "error": "native_auth_disabled",
            "message": "ネイティブ認証は現在無効です。",
        },
        404,
    )


def _pair_payload(pair, me: dict) -> dict:
    return {
        "ok": True,
        "token_type": "Bearer",
        "access_token": pair.access_token,
        "refresh_token": pair.refresh_token,
        "expires_in": pair.access_expires_in,
        "refresh_expires_at": pair.refresh_expires_at.isoformat(),
        "me": me,
    }


def serialize_me_for_user(user: AbstractBaseUser) -> dict[str, Any]:
    """Build me payload without session pending flags (native JWT path)."""
    from types import SimpleNamespace

    req = SimpleNamespace(user=user, session={})
    return serialize_me(req)  # type: ignore[arg-type]


def _authenticate_user(
    request: HttpRequest, data: dict
) -> tuple[AbstractBaseUser | None, dict | None, int | None]:
    """Validate credentials without calling django.contrib.auth.login."""
    email = data.get("email") or data.get("username") or ""
    if not allow_login_rate_limit(request, email):
        payload, status = _rate_limited()
        return None, payload, status

    identifier = (email or "").strip()
    password = data.get("password") or ""
    if not identifier or not password:
        return (
            None,
            {
                "ok": False,
                "error": "invalid_credentials",
                "message": "メールアドレスまたはパスワードが正しくありません。",
            },
            400,
        )

    if identifier and "@" not in identifier:
        user = authenticate_identifier(identifier, password)
        if user is None:
            return (
                None,
                {
                    "ok": False,
                    "error": "invalid_credentials",
                    "message": "メールアドレスまたはパスワードが正しくありません。",
                },
                400,
            )
        return user, None, None

    form = EmailAuthenticationForm(
        request,
        data={"username": identifier.lower(), "password": password},
    )
    if form.is_valid():
        return form.get_user(), None, None

    # Correct password on inactive (unverified) account → verification required.
    pending = User.objects.filter(
        email__iexact=identifier.lower(), is_active=False
    ).first()
    if pending is not None and pending.check_password(password):
        return (
            None,
            {
                "ok": False,
                "error": "email_verification_required",
                "message": "メール認証が完了していません。認証コードを入力してください。",
                "pending_token": issue_pending_token(pending),
            },
            403,
        )

    return (
        None,
        {
            "ok": False,
            "error": "invalid_credentials",
            "errors": {
                k: [str(e) for e in errs] for k, errs in form.errors.items()
            },
            "message": "メールアドレスまたはパスワードが正しくありません。",
        },
        400,
    )


def native_login(request: HttpRequest, data: dict) -> tuple[dict, int]:
    if not native_jwt_enabled():
        return feature_disabled_payload()

    user, err, status = _authenticate_user(request, data)
    if err is not None:
        return err, status or 400
    assert user is not None

    pair = issue_token_pair(
        user,
        user_agent=request.META.get("HTTP_USER_AGENT", "")[:256],
        device_label=(data.get("device_label") or "")[:64],
    )
    me = serialize_me_for_user(user)
    return _pair_payload(pair, me), 200


def native_refresh(request: HttpRequest, data: dict) -> tuple[dict, int]:
    if not native_jwt_enabled():
        return feature_disabled_payload()

    raw = (data.get("refresh_token") or "").strip()
    if not raw:
        return (
            {
                "ok": False,
                "error": "invalid_refresh",
                "message": "リフレッシュトークンが必要です。",
            },
            400,
        )
    try:
        pair = rotate_refresh_token(
            raw,
            user_agent=request.META.get("HTTP_USER_AGENT", "")[:256],
            device_label=(data.get("device_label") or "")[:64],
        )
    except RefreshError as exc:
        return {"ok": False, "error": exc.code, "message": exc.message}, 401

    user, _ = user_from_access_token(pair.access_token)
    me = serialize_me_for_user(user)
    return _pair_payload(pair, me), 200


def native_logout(request: HttpRequest, data: dict) -> tuple[dict, int]:
    if not native_jwt_enabled():
        return feature_disabled_payload()

    raw = (data.get("refresh_token") or "").strip()
    revoke_all = bool(data.get("revoke_all"))
    # Prefer Bearer identity when present
    bearer = extract_bearer(request.META.get("HTTP_AUTHORIZATION"))
    user = None
    if bearer:
        try:
            user, _ = user_from_access_token(bearer)
        except jwt.PyJWTError:
            user = None

    if revoke_all and user is not None:
        revoke_user_refresh_tokens(user)
    elif raw:
        revoke_refresh_token(raw)
    elif user is not None:
        # No refresh provided: revoke all for this user as safe logout.
        revoke_user_refresh_tokens(user)

    return {"ok": True}, 200


def native_me(request: HttpRequest) -> tuple[dict, int]:
    if not native_jwt_enabled():
        return feature_disabled_payload()

    bearer = extract_bearer(request.META.get("HTTP_AUTHORIZATION"))
    if not bearer:
        return (
            {
                "ok": False,
                "error": "not_authenticated",
                "message": "認証が必要です。",
                "me": {
                    "authenticated": False,
                    "user": None,
                },
            },
            401,
        )
    try:
        user, _ = user_from_access_token(bearer)
    except jwt.PyJWTError:
        return (
            {
                "ok": False,
                "error": "invalid_token",
                "message": "アクセストークンが無効または期限切れです。",
            },
            401,
        )
    return {"ok": True, "me": serialize_me_for_user(user)}, 200


# --- Signup / OTP / password-reset / account switch (reuse SPA business rules) ---

from django.conf import settings
from django.db import transaction

from .account_identity_services import (
    AccountIdentityError,
    same_person,
    serialize_linked_profiles_payload,
)
from .auth_api_services import (
    _persist_signup_user,
    form_field_errors,
)
from .forms import (
    PasswordResetOTPVerifyForm,
    PasswordResetRequestForm,
    PasswordResetSetForm,
    SignUpForm,
    SignupOTPVerifyForm,
)
from .native_jwt_services import (
    PASSWORD_RESET_TYP,
    PASSWORD_RESET_VERIFIED_TYP,
    issue_password_reset_token,
    issue_password_reset_verified_token,
    user_from_pending_token,
    user_from_typed_token,
)
from .otp_services import (
    EmailConfigurationError,
    create_and_send_password_reset_otp,
    create_and_send_signup_otp,
    verify_password_reset_otp,
    verify_signup_otp,
)
from .rate_limit_services import (
    allow_otp_verify_rate_limit,
    allow_reset_otp_send,
    allow_signup_otp_send,
)


def native_signup(request: HttpRequest, data: dict) -> tuple[dict, int]:
    if not native_jwt_enabled():
        return feature_disabled_payload()

    form = SignUpForm(
        {
            "email": data.get("email") or "",
            "password1": data.get("password1") or "",
            "password2": data.get("password2") or "",
            "accept_terms": data.get("accept_terms")
            in (True, "true", "True", "1", "on", 1),
        }
    )
    if not form.is_valid():
        return (
            {
                "ok": False,
                "error": "validation",
                "errors": form_field_errors(form),
                "message": "入力内容を確認してください。",
            },
            400,
        )
    if not allow_signup_otp_send(request, form.cleaned_data["email"]):
        return _rate_limited()
    try:
        with transaction.atomic():
            user = _persist_signup_user(form)
            create_and_send_signup_otp(user)
    except EmailConfigurationError as exc:
        return (
            {"ok": False, "error": "email_config", "message": str(exc)},
            503,
        )
    except Exception:
        return (
            {
                "ok": False,
                "error": "email_send_failed",
                "message": "認証メールの送信に失敗しました。",
            },
            500,
        )
    console = bool(getattr(settings, "EMAIL_USE_CONSOLE_FALLBACK", False))
    return (
        {
            "ok": True,
            "pending_token": issue_pending_token(user),
            "masked_email": user.email,
            "console_fallback": console,
            "message": (
                "開発モード: 認証コードはサーバーのターミナルに出力されています。"
                if console
                else f"{user.email} に6桁の認証コードを送信しました。"
            ),
        },
        201,
    )


def _pending_user_from_data(data: dict):
    raw = (data.get("pending_token") or "").strip()
    if not raw:
        return None, (
            {
                "ok": False,
                "error": "no_pending",
                "message": "新規登録からやり直してください。",
            },
            400,
        )
    try:
        user, _ = user_from_pending_token(raw)
        return user, None
    except jwt.PyJWTError:
        return None, (
            {
                "ok": False,
                "error": "invalid_pending_token",
                "message": "認証セッションが無効または期限切れです。新規登録からやり直してください。",
            },
            401,
        )


def native_verify_signup(request: HttpRequest, data: dict) -> tuple[dict, int]:
    if not native_jwt_enabled():
        return feature_disabled_payload()

    user, err = _pending_user_from_data(data)
    if err is not None:
        return err
    assert user is not None
    email = user.email
    if not allow_otp_verify_rate_limit(request, email):
        return _rate_limited()

    form = SignupOTPVerifyForm({"code": data.get("code") or ""})
    if not form.is_valid():
        return (
            {
                "ok": False,
                "error": "validation",
                "errors": form_field_errors(form),
                "masked_email": user.email,
            },
            400,
        )
    error = verify_signup_otp(user, form.cleaned_data["code"])
    if error:
        return (
            {
                "ok": False,
                "error": "invalid_code",
                "message": error,
                "masked_email": user.email,
            },
            400,
        )
    user.is_active = True
    user.save(update_fields=["is_active"])
    pair = issue_token_pair(
        user,
        user_agent=request.META.get("HTTP_USER_AGENT", "")[:256],
        device_label=(data.get("device_label") or "")[:64],
    )
    return (
        {
            **_pair_payload(pair, serialize_me_for_user(user)),
            "message": "メール認証が完了しました。ようこそ、わせわせへ！",
        },
        200,
    )


def native_verify_resend(request: HttpRequest, data: dict) -> tuple[dict, int]:
    if not native_jwt_enabled():
        return feature_disabled_payload()

    user, err = _pending_user_from_data(data)
    if err is not None:
        return err
    assert user is not None
    if not allow_signup_otp_send(request, user.email):
        return _rate_limited()
    try:
        create_and_send_signup_otp(user)
    except EmailConfigurationError as exc:
        return ({"ok": False, "error": "email_config", "message": str(exc)}, 503)
    except Exception:
        return (
            {
                "ok": False,
                "error": "email_send_failed",
                "message": "認証メールの送信に失敗しました。",
            },
            500,
        )
    return (
        {
            "ok": True,
            "pending_token": issue_pending_token(user),
            "message": "認証コードを再送信しました。",
            "masked_email": user.email,
        },
        200,
    )


def native_password_reset_request(
    request: HttpRequest, data: dict
) -> tuple[dict, int]:
    if not native_jwt_enabled():
        return feature_disabled_payload()

    form = PasswordResetRequestForm({"email": data.get("email") or ""})
    if not form.is_valid():
        return (
            {
                "ok": False,
                "error": "validation",
                "errors": form_field_errors(form),
            },
            400,
        )
    email = form.cleaned_data["email"]
    if not allow_reset_otp_send(request, email):
        return _rate_limited()
    user = User.objects.filter(email__iexact=email).first()
    if not user:
        return (
            {
                "ok": False,
                "error": "not_found",
                "errors": {"email": ["このメールアドレスは登録されていません。"]},
                "message": "このメールアドレスは登録されていません。",
            },
            400,
        )
    if not user.is_active:
        return (
            {
                "ok": False,
                "error": "inactive",
                "message": "このアカウントはまだメール認証が完了していません。",
            },
            400,
        )
    try:
        create_and_send_password_reset_otp(user)
    except EmailConfigurationError as exc:
        return ({"ok": False, "error": "email_config", "message": str(exc)}, 503)
    except Exception:
        return (
            {
                "ok": False,
                "error": "email_send_failed",
                "message": "確認メールの送信に失敗しました。",
            },
            500,
        )
    console = bool(getattr(settings, "EMAIL_USE_CONSOLE_FALLBACK", False))
    return (
        {
            "ok": True,
            "reset_token": issue_password_reset_token(user),
            "masked_email": user.email,
            "console_fallback": console,
            "message": (
                "開発モード: 確認コードはサーバーのターミナルに出力されています。"
                if console
                else f"{user.email} に6桁の確認コードを送信しました。"
            ),
        },
        200,
    )


def _reset_user_from_token(raw: str, *, expected_typ: str):
    raw = (raw or "").strip()
    if not raw:
        return None, (
            {
                "ok": False,
                "error": "no_pending",
                "message": "パスワード再設定はメールアドレスの入力からやり直してください。",
            },
            400,
        )
    try:
        user, _ = user_from_typed_token(
            raw, expected_typ=expected_typ, require_active=True
        )
        return user, None
    except jwt.PyJWTError:
        return None, (
            {
                "ok": False,
                "error": "invalid_reset_token",
                "message": "再設定セッションが無効または期限切れです。",
            },
            401,
        )


def native_password_reset_verify(
    request: HttpRequest, data: dict
) -> tuple[dict, int]:
    if not native_jwt_enabled():
        return feature_disabled_payload()

    user, err = _reset_user_from_token(
        data.get("reset_token") or "", expected_typ=PASSWORD_RESET_TYP
    )
    if err is not None:
        return err
    assert user is not None
    if not allow_otp_verify_rate_limit(request, user.email):
        return _rate_limited()
    form = PasswordResetOTPVerifyForm({"code": data.get("code") or ""})
    if not form.is_valid():
        return (
            {
                "ok": False,
                "error": "validation",
                "errors": form_field_errors(form),
                "masked_email": user.email,
            },
            400,
        )
    error = verify_password_reset_otp(user, form.cleaned_data["code"])
    if error:
        return (
            {
                "ok": False,
                "error": "invalid_code",
                "message": error,
                "masked_email": user.email,
            },
            400,
        )
    return (
        {
            "ok": True,
            "reset_verified_token": issue_password_reset_verified_token(user),
            "message": "確認コードが正しいことを確認しました。",
        },
        200,
    )


def native_password_reset_resend(
    request: HttpRequest, data: dict
) -> tuple[dict, int]:
    if not native_jwt_enabled():
        return feature_disabled_payload()

    user, err = _reset_user_from_token(
        data.get("reset_token") or "", expected_typ=PASSWORD_RESET_TYP
    )
    if err is not None:
        return err
    assert user is not None
    if not allow_reset_otp_send(request, user.email):
        return _rate_limited()
    try:
        create_and_send_password_reset_otp(user)
    except EmailConfigurationError as exc:
        return ({"ok": False, "error": "email_config", "message": str(exc)}, 503)
    except Exception:
        return (
            {
                "ok": False,
                "error": "email_send_failed",
                "message": "確認メールの送信に失敗しました。",
            },
            500,
        )
    return (
        {
            "ok": True,
            "reset_token": issue_password_reset_token(user),
            "message": "確認コードを再送信しました。",
            "masked_email": user.email,
        },
        200,
    )


def native_password_reset_set(
    request: HttpRequest, data: dict
) -> tuple[dict, int]:
    if not native_jwt_enabled():
        return feature_disabled_payload()

    user, err = _reset_user_from_token(
        data.get("reset_verified_token") or "",
        expected_typ=PASSWORD_RESET_VERIFIED_TYP,
    )
    if err is not None:
        body, status = err
        if body.get("error") == "no_pending":
            body = {
                "ok": False,
                "error": "not_verified",
                "message": "確認コードの入力からやり直してください。",
            }
        return body, status
    assert user is not None
    form = PasswordResetSetForm(
        {
            "password1": data.get("password1") or "",
            "password2": data.get("password2") or "",
        }
    )
    if not form.is_valid():
        return (
            {
                "ok": False,
                "error": "validation",
                "errors": form_field_errors(form),
            },
            400,
        )
    user.set_password(form.cleaned_data["password1"])
    user.save(update_fields=["password"])
    # Invalidate all native refresh sessions after password change.
    revoke_user_refresh_tokens(user)
    return (
        {
            "ok": True,
            "message": "パスワードを再設定しました。新しいパスワードでログインしてください。",
        },
        200,
    )


def native_switch_profile(request: HttpRequest, data: dict) -> tuple[dict, int]:
    """Switch linked profile: revoke current refresh, issue tokens for target."""
    if not native_jwt_enabled():
        return feature_disabled_payload()

    bearer = extract_bearer(request.META.get("HTTP_AUTHORIZATION"))
    if not bearer:
        return (
            {
                "ok": False,
                "error": "not_authenticated",
                "message": "認証が必要です。",
            },
            401,
        )
    try:
        actor, _ = user_from_access_token(bearer)
    except jwt.PyJWTError:
        return (
            {
                "ok": False,
                "error": "invalid_token",
                "message": "アクセストークンが無効または期限切れです。",
            },
            401,
        )

    try:
        target_id = int(data.get("user_id"))
    except (TypeError, ValueError):
        return (
            {"ok": False, "error": "invalid_user", "message": "ユーザーが不正です。"},
            400,
        )
    target = User.objects.filter(pk=target_id, is_active=True).first()
    if target is None:
        return (
            {"ok": False, "error": "not_found", "message": "ユーザーが見つかりません。"},
            404,
        )
    if not same_person(actor, target):
        return (
            {
                "ok": False,
                "error": "forbidden",
                "message": "切り替えできません。",
            },
            403,
        )

    raw_refresh = (data.get("refresh_token") or "").strip()
    if raw_refresh:
        revoke_refresh_token(raw_refresh)
    else:
        revoke_user_refresh_tokens(actor)

    pair = issue_token_pair(
        target,
        user_agent=request.META.get("HTTP_USER_AGENT", "")[:256],
        device_label=(data.get("device_label") or "")[:64],
    )
    linked = serialize_linked_profiles_payload(target)
    return (
        {
            **_pair_payload(pair, serialize_me_for_user(target)),
            "linked_profiles": linked["profiles"],
            "can_add_linked_profile": linked["can_add"],
            "linked_profile_max": linked["max"],
        },
        200,
    )
