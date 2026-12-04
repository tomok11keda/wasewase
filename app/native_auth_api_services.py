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
