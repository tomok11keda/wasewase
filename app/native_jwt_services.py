"""Short-lived JWT access + rotating opaque refresh for the native Expo client.

Designed without Django REST Framework. Session/CSRF SPA auth is untouched.
"""

from __future__ import annotations

import hashlib
import logging
import secrets
import uuid
from dataclasses import dataclass
from datetime import timedelta
from typing import Any

import jwt
from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import transaction
from django.utils import timezone

from .models import NativeRefreshToken

logger = logging.getLogger(__name__)
User = get_user_model()

ACCESS_TYP = "access"
PENDING_TYP = "pending_verification"
PASSWORD_RESET_TYP = "password_reset"
PASSWORD_RESET_VERIFIED_TYP = "password_reset_verified"
ALGORITHM = "HS256"


def native_jwt_enabled() -> bool:
    return bool(getattr(settings, "WASE_NATIVE_JWT_AUTH_ENABLED", False))


def _signing_key() -> str:
    dedicated = (getattr(settings, "WASE_JWT_SIGNING_KEY", "") or "").strip()
    if dedicated:
        return dedicated
    # Dev/test fallback only — production must set WASE_JWT_SIGNING_KEY.
    return f"{settings.SECRET_KEY}:wase-native-jwt-v1"


def access_ttl_seconds() -> int:
    return int(getattr(settings, "WASE_JWT_ACCESS_TTL_SECONDS", 900))


def refresh_ttl_seconds() -> int:
    return int(getattr(settings, "WASE_JWT_REFRESH_TTL_SECONDS", 60 * 60 * 24 * 30))


def pending_ttl_seconds() -> int:
    return int(getattr(settings, "WASE_JWT_PENDING_TTL_SECONDS", 900))


def hash_refresh_secret(raw: str) -> str:
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def issue_access_token(user, *, family_id=None) -> str:
    now = timezone.now()
    payload = {
        "sub": str(user.pk),
        "typ": ACCESS_TYP,
        **({"sid": str(family_id)} if family_id else {}),
        "jti": str(uuid.uuid4()),
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(seconds=access_ttl_seconds())).timestamp()),
    }
    return jwt.encode(payload, _signing_key(), algorithm=ALGORITHM)


def _issue_typed_token(user, *, typ: str, ttl_seconds: int | None = None) -> str:
    now = timezone.now()
    ttl = ttl_seconds if ttl_seconds is not None else pending_ttl_seconds()
    payload = {
        "sub": str(user.pk),
        "typ": typ,
        "jti": str(uuid.uuid4()),
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(seconds=ttl)).timestamp()),
    }
    return jwt.encode(payload, _signing_key(), algorithm=ALGORITHM)


def issue_pending_token(user) -> str:
    """Short-lived token for unverified signup / login-pending OTP flows."""
    return _issue_typed_token(user, typ=PENDING_TYP)


def issue_password_reset_token(user) -> str:
    return _issue_typed_token(user, typ=PASSWORD_RESET_TYP)


def issue_password_reset_verified_token(user) -> str:
    return _issue_typed_token(user, typ=PASSWORD_RESET_VERIFIED_TYP)


def decode_token(token: str, *, expected_typ: str) -> dict[str, Any]:
    payload = jwt.decode(
        token,
        _signing_key(),
        algorithms=[ALGORITHM],
        options={"require": ["exp", "iat", "sub", "typ", "jti"]},
    )
    if payload.get("typ") != expected_typ:
        raise jwt.InvalidTokenError("unexpected token typ")
    return payload


def user_from_typed_token(
    token: str,
    *,
    expected_typ: str,
    require_active: bool | None = None,
):
    """Resolve user from a typed JWT. require_active: True/False/None=any."""
    payload = decode_token(token, expected_typ=expected_typ)
    user_id = payload.get("sub")
    qs = User.objects.filter(pk=user_id)
    if require_active is True:
        qs = qs.filter(is_active=True)
    elif require_active is False:
        qs = qs.filter(is_active=False)
    user = qs.first()
    if user is None:
        raise jwt.InvalidTokenError("user missing or wrong activation state")
    return user, payload


def user_from_access_token(token: str):
    return user_from_typed_token(token, expected_typ=ACCESS_TYP, require_active=True)


def user_from_pending_token(token: str):
    return user_from_typed_token(
        token, expected_typ=PENDING_TYP, require_active=False
    )


@dataclass
class TokenPair:
    access_token: str
    refresh_token: str
    access_expires_in: int
    refresh_expires_at: timezone.datetime
    family_id: uuid.UUID


def issue_token_pair(
    user,
    *,
    user_agent: str = "",
    device_label: str = "",
    family_id: uuid.UUID | None = None,
) -> TokenPair:
    raw_refresh = secrets.token_urlsafe(48)
    family = family_id or uuid.uuid4()
    expires_at = timezone.now() + timedelta(seconds=refresh_ttl_seconds())
    NativeRefreshToken.objects.create(
        user=user,
        token_hash=hash_refresh_secret(raw_refresh),
        family_id=family,
        expires_at=expires_at,
        user_agent=(user_agent or "")[:256],
        device_label=(device_label or "")[:64],
    )
    return TokenPair(
        access_token=issue_access_token(user, family_id=family),
        refresh_token=raw_refresh,
        access_expires_in=access_ttl_seconds(),
        refresh_expires_at=expires_at,
        family_id=family,
    )


class RefreshError(Exception):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code
        self.message = message


def rotate_refresh_token(
    raw_refresh: str,
    *,
    user_agent: str = "",
    device_label: str = "",
) -> TokenPair:
    """Rotate refresh token. Reuse of a revoked token revokes the whole family.

    Family revocation on reuse must commit before raising — otherwise an
    enclosing ``atomic`` block would roll back the protection.
    """
    token_hash = hash_refresh_secret(raw_refresh)
    reuse_family = None
    reuse_user_id = None

    with transaction.atomic():
        row = (
            NativeRefreshToken.objects.select_for_update()
            .filter(token_hash=token_hash)
            .first()
        )
        if row is None:
            raise RefreshError("invalid_refresh", "リフレッシュトークンが無効です。")

        if row.revoked_at is not None:
            # Reuse detection: revoke entire family (committed on block exit).
            NativeRefreshToken.objects.filter(
                family_id=row.family_id, revoked_at__isnull=True
            ).update(revoked_at=timezone.now())
            reuse_family = row.family_id
            reuse_user_id = row.user_id
        elif row.expires_at <= timezone.now():
            row.revoked_at = timezone.now()
            row.save(update_fields=["revoked_at"])
            raise RefreshError(
                "refresh_expired", "リフレッシュトークンの有効期限が切れています。"
            )
        elif not row.user.is_active:
            row.revoked_at = timezone.now()
            row.save(update_fields=["revoked_at"])
            raise RefreshError("user_inactive", "このアカウントは無効です。")
        else:
            user = row.user
            pair = issue_token_pair(
                user,
                user_agent=user_agent or row.user_agent,
                device_label=device_label or row.device_label,
                family_id=row.family_id,
            )
            new_row = NativeRefreshToken.objects.get(
                token_hash=hash_refresh_secret(pair.refresh_token)
            )
            row.revoked_at = timezone.now()
            row.replaced_by = new_row
            row.save(update_fields=["revoked_at", "replaced_by"])
            return pair

    if reuse_family is not None:
        logger.warning(
            "native_jwt.refresh_reuse family=%s user=%s",
            reuse_family,
            reuse_user_id,
        )
        raise RefreshError(
            "refresh_reuse",
            "リフレッシュトークンの再利用を検知したためセッションを無効化しました。",
        )
    raise RefreshError("invalid_refresh", "リフレッシュトークンが無効です。")


def revoke_refresh_token(raw_refresh: str) -> bool:
    """Revoke one refresh token. Returns True if a row was found."""
    token_hash = hash_refresh_secret(raw_refresh)
    updated = NativeRefreshToken.objects.filter(
        token_hash=token_hash, revoked_at__isnull=True
    ).update(revoked_at=timezone.now())
    return bool(updated)


def revoke_user_refresh_tokens(user) -> int:
    """Revoke all active refresh tokens for a user (logout-all / account switch)."""
    return NativeRefreshToken.objects.filter(
        user=user, revoked_at__isnull=True
    ).update(revoked_at=timezone.now())


def extract_bearer(authorization: str | None) -> str | None:
    if not authorization:
        return None
    parts = authorization.split(None, 1)
    if len(parts) != 2 or parts[0].lower() != "bearer":
        return None
    token = parts[1].strip()
    return token or None
