"""Native JWT auth JSON endpoints (Expo). CSRF-exempt; Bearer-based.

Gated by WASE_NATIVE_JWT_AUTH_ENABLED (default False). SPA session auth
routes under /api/v1/auth/* are unchanged.
"""

from __future__ import annotations

import json
import logging

from django.http import HttpRequest, JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_GET, require_POST

from . import native_auth_api_services as svc

logger = logging.getLogger(__name__)


def _parse_json(request: HttpRequest) -> dict:
    if request.content_type and "application/json" in request.content_type:
        try:
            return json.loads(request.body.decode("utf-8") or "{}")
        except json.JSONDecodeError:
            return {}
    return {k: request.POST.get(k) for k in request.POST.keys()}


def _json(payload: dict, status: int = 200) -> JsonResponse:
    return JsonResponse(payload, status=status)


@csrf_exempt
@require_POST
def api_v1_native_auth_login(request: HttpRequest) -> JsonResponse:
    data = _parse_json(request)
    # Never log email/password/tokens
    logger.info("native_auth.login attempt")
    payload, status = svc.native_login(request, data)
    return _json(payload, status)


@csrf_exempt
@require_POST
def api_v1_native_auth_refresh(request: HttpRequest) -> JsonResponse:
    data = _parse_json(request)
    logger.info("native_auth.refresh")
    payload, status = svc.native_refresh(request, data)
    return _json(payload, status)


@csrf_exempt
@require_POST
def api_v1_native_auth_logout(request: HttpRequest) -> JsonResponse:
    data = _parse_json(request)
    logger.info("native_auth.logout")
    payload, status = svc.native_logout(request, data)
    return _json(payload, status)


@csrf_exempt
@require_GET
def api_v1_native_auth_me(request: HttpRequest) -> JsonResponse:
    payload, status = svc.native_me(request)
    return _json(payload, status)


@csrf_exempt
@require_POST
def api_v1_native_auth_signup(request: HttpRequest) -> JsonResponse:
    data = _parse_json(request)
    logger.info("native_auth.signup attempt")
    payload, status = svc.native_signup(request, data)
    return _json(payload, status)


@csrf_exempt
@require_POST
def api_v1_native_auth_verify(request: HttpRequest) -> JsonResponse:
    data = _parse_json(request)
    logger.info("native_auth.verify_otp attempt")
    payload, status = svc.native_verify_signup(request, data)
    return _json(payload, status)


@csrf_exempt
@require_POST
def api_v1_native_auth_verify_resend(request: HttpRequest) -> JsonResponse:
    data = _parse_json(request)
    logger.info("native_auth.verify_otp_resend")
    payload, status = svc.native_verify_resend(request, data)
    return _json(payload, status)


@csrf_exempt
@require_POST
def api_v1_native_auth_password_reset(request: HttpRequest) -> JsonResponse:
    data = _parse_json(request)
    logger.info("native_auth.password_reset_request")
    payload, status = svc.native_password_reset_request(request, data)
    return _json(payload, status)


@csrf_exempt
@require_POST
def api_v1_native_auth_password_reset_verify(request: HttpRequest) -> JsonResponse:
    data = _parse_json(request)
    logger.info("native_auth.password_reset_verify")
    payload, status = svc.native_password_reset_verify(request, data)
    return _json(payload, status)


@csrf_exempt
@require_POST
def api_v1_native_auth_password_reset_resend(request: HttpRequest) -> JsonResponse:
    data = _parse_json(request)
    logger.info("native_auth.password_reset_resend")
    payload, status = svc.native_password_reset_resend(request, data)
    return _json(payload, status)


@csrf_exempt
@require_POST
def api_v1_native_auth_password_reset_set(request: HttpRequest) -> JsonResponse:
    data = _parse_json(request)
    logger.info("native_auth.password_reset_set")
    payload, status = svc.native_password_reset_set(request, data)
    return _json(payload, status)


@csrf_exempt
@require_POST
def api_v1_native_auth_switch_profile(request: HttpRequest) -> JsonResponse:
    data = _parse_json(request)
    logger.info("native_auth.switch_profile")
    payload, status = svc.native_switch_profile(request, data)
    return _json(payload, status)


@csrf_exempt
@require_POST
def api_v1_native_profile_create(request: HttpRequest) -> JsonResponse:
    from .native_profile_services import transition_profile
    payload, status = transition_profile(request, _parse_json(request), action="create")
    return _json(payload, status)


@csrf_exempt
@require_POST
def api_v1_native_profile_delete(request: HttpRequest) -> JsonResponse:
    from .native_profile_services import transition_profile
    payload, status = transition_profile(request, _parse_json(request), action="delete")
    return _json(payload, status)


@csrf_exempt
@require_POST
def api_v1_native_profile_withdraw(request: HttpRequest) -> JsonResponse:
    from .native_profile_services import transition_profile
    payload, status = transition_profile(request, _parse_json(request), action="withdraw")
    return _json(payload, status)
