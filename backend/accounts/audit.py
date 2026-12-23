from typing import Any

from .models import AuditLog


def _extract_client_ip(request) -> str:
    if request is None:
        return ""
    forwarded = request.META.get("HTTP_X_FORWARDED_FOR", "")
    if forwarded:
        return forwarded.split(",")[0].strip()[:64]
    return str(request.META.get("REMOTE_ADDR", "") or "")[:64]


def record_audit(
    *,
    action: str,
    summary: str,
    request=None,
    user=None,
    actor_discord_id: str = "",
    actor_nickname: str = "",
    target_type: str = "",
    target_id: Any = "",
    metadata: dict[str, Any] | None = None,
) -> AuditLog:
    resolved_user = user
    if resolved_user is None and request is not None:
        req_user = getattr(request, "user", None)
        if req_user is not None and getattr(req_user, "is_authenticated", False):
            resolved_user = req_user

    resolved_discord_id = actor_discord_id
    resolved_nickname = actor_nickname
    if resolved_user is not None:
        profile = getattr(resolved_user, "discord_profile", None)
        if profile is not None:
            resolved_discord_id = resolved_discord_id or profile.discord_id
            resolved_nickname = resolved_nickname or profile.display_nickname
        else:
            resolved_nickname = resolved_nickname or resolved_user.username

    return AuditLog.objects.create(
        actor=resolved_user,
        actor_discord_id=str(resolved_discord_id)[:32],
        actor_nickname=str(resolved_nickname)[:120],
        action=action[:64],
        target_type=target_type[:64],
        target_id=str(target_id)[:64] if target_id not in (None, "") else "",
        summary=summary[:300],
        metadata=metadata or {},
        ip_address=_extract_client_ip(request),
    )
