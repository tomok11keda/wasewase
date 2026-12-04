"""Narrow Bearer JWT adapter for /api/v1/* — SPA session auth unchanged.

Runs only when WASE_NATIVE_JWT_AUTH_ENABLED and Authorization: Bearer is present.
- Before CSRF: mark csrf_processing_done so cookie-less native clients can mutate.
- After AuthenticationMiddleware: attach request.user from access JWT.
- Invalid Bearer → hard 401 (no anonymous fallback while claiming a Bearer).
"""

from __future__ import annotations

import logging

import jwt
from django.http import HttpRequest, HttpResponse, JsonResponse

from .native_jwt_services import (
    extract_bearer,
    native_jwt_enabled,
    user_from_access_token,
)

logger = logging.getLogger(__name__)


def _is_api_v1(path: str) -> bool:
    return (path or "").startswith("/api/v1/")


class NativeBearerCsrfExemptMiddleware:
    """Skip CSRF for API v1 requests that present a Bearer token (flag on).

    Must be installed *before* CsrfViewMiddleware. Session/cookie SPA requests
    without Bearer remain fully CSRF-protected.
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request: HttpRequest) -> HttpResponse:
        if (
            native_jwt_enabled()
            and _is_api_v1(request.path or "")
            and extract_bearer(request.META.get("HTTP_AUTHORIZATION"))
        ):
            request.csrf_processing_done = True
        return self.get_response(request)


class NativeBearerAuthenticationMiddleware:
    """Attach request.user from Bearer access JWT when session is anonymous."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request: HttpRequest) -> HttpResponse:
        request.native_jwt_authenticated = False
        if not native_jwt_enabled() or not _is_api_v1(request.path or ""):
            return self.get_response(request)

        bearer = extract_bearer(request.META.get("HTTP_AUTHORIZATION"))
        if not bearer:
            return self.get_response(request)

        # Session already authenticated: do not override (SPA + cookie wins).
        user = getattr(request, "user", None)
        if user is not None and getattr(user, "is_authenticated", False):
            return self.get_response(request)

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

        request.user = jwt_user
        request.native_jwt_authenticated = True
        return self.get_response(request)
