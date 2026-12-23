"""Cookie-less linked-profile transitions. Existing SPA endpoints are unchanged."""
import jwt
from django.db import transaction
from django.utils import timezone

from .account_deletion_services import SuperuserDeletionDenied
from .account_identity_services import (
    AccountIdentityError, create_linked_profile, delete_current_linked_profile,
    delete_entire_identity, ensure_identity, linked_users, same_person,
)
from .models import AccountIdentity, DevicePushToken, NativeRefreshToken, User
from .native_auth_api_services import _pair_payload, feature_disabled_payload, serialize_me_for_user
from .native_jwt_services import (
    extract_bearer, hash_refresh_secret, issue_token_pair, native_jwt_enabled,
    user_from_access_token,
)
from .organization_services import LastOrganizationOwnerError, serialize_last_owner_organizations


def _parse_user_id(raw):
    try:
        return int(raw)
    except (TypeError, ValueError):
        return None


def transition_profile(request, data, *, action):
    if not native_jwt_enabled():
        return feature_disabled_payload()
    if not isinstance(data, dict):
        return {"ok": False, "error": "invalid_request", "message": "リクエストが不正です。"}, 400
    try:
        actor, _ = user_from_access_token(extract_bearer(request.META.get("HTTP_AUTHORIZATION")) or "")
    except jwt.PyJWTError:
        return {"ok": False, "error": "invalid_token", "message": "アクセストークンが無効または期限切れです。"}, 401
    # Preserve the existing forbidden-target response before session validation.
    if action == "switch":
        target_id = _parse_user_id(data.get("user_id"))
        if target_id is None:
            return {"ok": False, "error": "invalid_user", "message": "ユーザーが不正です。"}, 400
        target = User.objects.filter(pk=target_id, is_active=True).first()
        if target is None:
            return {"ok": False, "error": "not_found", "message": "ユーザーが見つかりません。"}, 404
        if not same_person(actor, target):
            return {"ok": False, "error": "forbidden", "message": "切り替えできません。"}, 403
    raw = data.get("refresh_token")
    if not isinstance(raw, str) or not raw.strip():
        return {"ok": False, "error": "refresh_required", "message": "再ログインしてください。"}, 400
    try:
        with transaction.atomic():
            # Serialize operations for this person, including the first identity creation.
            if actor.identity_id:
                AccountIdentity.objects.select_for_update().get(pk=actor.identity_id)
                actor = User.objects.select_for_update().get(pk=actor.pk, is_active=True)
            else:
                actor = User.objects.select_for_update().get(pk=actor.pk, is_active=True)
                identity = ensure_identity(actor)
                AccountIdentity.objects.select_for_update().get(pk=identity.pk)
            refresh = NativeRefreshToken.objects.select_for_update().filter(
                token_hash=hash_refresh_secret(raw.strip()), user=actor,
                revoked_at__isnull=True, expires_at__gt=timezone.now(),
            ).first()
            if refresh is None:
                raise AccountIdentityError("invalid_refresh", status=401, message="再ログインしてください。")
            # Claim only the supplied session. Roll back this claim on any failure.
            if NativeRefreshToken.objects.filter(pk=refresh.pk, revoked_at__isnull=True).update(revoked_at=timezone.now()) != 1:
                raise AccountIdentityError("invalid_refresh", status=401, message="再ログインしてください。")
            request.user = actor
            if action == "switch":
                target_id = _parse_user_id(data.get("user_id"))
                if target_id is None:
                    raise AccountIdentityError("invalid_user", message="ユーザーが不正です。")
                target = User.objects.filter(pk=target_id, is_active=True).first()
                if target is None:
                    raise AccountIdentityError("not_found", status=404, message="ユーザーが見つかりません。")
                if not same_person(actor, target):
                    raise AccountIdentityError("forbidden", status=403, message="切り替えできません。")
            elif action == "create":
                target = create_linked_profile(actor, username=str(data.get("username") or ""), display_name=str(data.get("display_name") or ""))
            elif action in ("delete", "withdraw"):
                expected = "DELETE_PROFILE" if action == "delete" else "DELETE_ALL_PROFILES"
                confirmed_id = _parse_user_id(data.get("user_id"))
                if data.get("confirmation") != expected or confirmed_id != actor.pk:
                    raise AccountIdentityError("confirmation_required", message="削除対象を確認してください。")
                if action == "delete":
                    # Final-profile deletion is a different, explicitly confirmed operation.
                    if len(linked_users(actor)) < 2:
                        raise AccountIdentityError("withdrawal_required", message="最後のプロフィールは全アカウント退会から削除してください。")
                    target = delete_current_linked_profile(request, login_remaining=False)
                else:
                    delete_entire_identity(request)
                    target = None
            else:
                raise AccountIdentityError("invalid_action")
            if target is None:
                return {"ok": True, "deleted": True, "me": {"authenticated": False, "user": None}}, 200
            # Transfer only this device, never the actor's other installations.
            # The normal authenticated POST still repairs missing registrations.
            device = data.get("push_token")
            if action in ("create", "switch") and isinstance(device, str) and device:
                DevicePushToken.objects.filter(user=actor, token=device).update(
                    user=target, updated_at=timezone.now(),
                )
            pair = issue_token_pair(target, user_agent=request.META.get("HTTP_USER_AGENT", "")[:256])
            payload = _pair_payload(pair, serialize_me_for_user(target))
            if action == "switch":
                # Preserve the existing switch endpoint's top-level response fields.
                payload.update({k: payload["me"].get(k) for k in ("linked_profiles", "can_add_linked_profile", "linked_profile_max")})
            return payload, 200
    except User.DoesNotExist:
        return {"ok": False, "error": "invalid_token", "message": "アクセストークンが無効または期限切れです。"}, 401
    except AccountIdentityError as exc:
        return {"ok": False, "error": exc.code, "message": exc.message}, exc.status
    except SuperuserDeletionDenied:
        return {"ok": False, "error": "superuser", "message": "管理者は削除できません。"}, 403
    except LastOrganizationOwnerError as exc:
        return {"ok": False, "error": exc.code, "message": str(exc), "organizations": serialize_last_owner_organizations(exc.organizations)}, 409
