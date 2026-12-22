"""Narrow Bearer JWT adapter for native API paths — SPA session auth unchanged.

Security rules:
- CSRF is skipped ONLY for cookie-less requests with a *valid* access JWT.
- A junk/fake Bearer MUST NOT disable CSRF for session-cookie clients.
- Invalid Bearer on cookie-less native API paths → hard 401 (no anonymous fallthrough).
- Session-authenticated users are never overridden by Bearer.

Covered prefixes (explicit allowlist — NOT a global CSRF bypass):
- /api/v1/*
- /api/timetable/*  (legacy SPA timetable JSON; same Bearer rules as v1)
- /api/push-token/  (FCM device registration for Capacitor + RN)
"""

from __future__ import annotations

import logging

import jwt
from django.conf import settings
from django.http import HttpRequest, HttpResponse, JsonResponse

from .native_jwt_services import (
    extract_bearer,
    native_jwt_enabled,
    user_from_access_token,
)

logger = logging.getLogger(__name__)

# Explicit native Bearer prefixes. Keep this list narrow.
_NATIVE_BEARER_PREFIXES = (
    "/api/v1/",
    "/api/timetable/",
    "/api/push-token/",
)


def _is_native_bearer_path(path: str) -> bool:
    p = path or ""
    return any(p.startswith(prefix) for prefix in _NATIVE_BEARER_PREFIXES)


def _has_session_cookie(request: HttpRequest) -> bool:
    name = getattr(settings, "SESSION_COOKIE_NAME", "sessionid")
    return bool(request.COOKIES.get(name))


class NativeBearerCsrfExemptMiddleware:
    """Skip CSRF only for cookie-less native clients with a valid access JWT.

    Must be installed *before* CsrfViewMiddleware.
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request: HttpRequest) -> HttpResponse:
        request._native_bearer_prechecked = None  # type: ignore[attr-defined]
        if not (
            native_jwt_enabled()
            and _is_native_bearer_path(request.path or "")
        ):
            return self.get_response(request)

        bearer = extract_bearer(request.META.get("HTTP_AUTHORIZATION"))
        if not bearer:
            return self.get_response(request)

        # Session-cookie browsers (SPA) must keep CSRF even if a Bearer is sent.
        if _has_session_cookie(request):
            return self.get_response(request)

        try:
            jwt_user, _payload = user_from_access_token(bearer)
        except jwt.PyJWTError:
            logger.info("native_bearer.invalid_or_expired_pre_csrf")
            return JsonResponse(
                {
                    "ok": False,
                    "error": "invalid_token",
                    "message": "アクセストークンが無効または期限切れです。",
                },
                status=401,
            )

        request.csrf_processing_done = True
        request.native_session_family = _payload.get("sid")
        request._native_bearer_prechecked = jwt_user  # type: ignore[attr-defined]
        return self.get_response(request)


class NativeBearerAuthenticationMiddleware:
    """Attach request.user from Bearer access JWT when session is anonymous."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request: HttpRequest) -> HttpResponse:
        request.native_jwt_authenticated = False
        if not native_jwt_enabled() or not _is_native_bearer_path(
            request.path or ""
        ):
            return self.get_response(request)

        bearer = extract_bearer(request.META.get("HTTP_AUTHORIZATION"))
        if not bearer:
            return self.get_response(request)

        # Session already authenticated: do not override (SPA + cookie wins).
        user = getattr(request, "user", None)
        if user is not None and getattr(user, "is_authenticated", False):
            return self.get_response(request)

        prechecked = getattr(request, "_native_bearer_prechecked", None)
        if prechecked is not None:
            request.user = prechecked
            request.native_jwt_authenticated = True
            return self.get_response(request)

        # Session-cookie + Bearer path: validate here (CSRF was not skipped).
        try:
            jwt_user, _payload = user_from_access_token(bearer)
        except jwt.PyJWTError:
            logger.info("native_bearer.invalid_or_expired")
            return JsonResponse(
                {
                    "ok": False,
                    "error": "invalid_token",
                    "message": "アクセストークンが無効または期限切れです。",
                },
                status=401,
            )

        request.native_session_family = _payload.get("sid")
        request.user = jwt_user
        request.native_jwt_authenticated = True
        return self.get_response(request)
